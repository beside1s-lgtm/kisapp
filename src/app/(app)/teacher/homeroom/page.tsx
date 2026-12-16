'use client';

import { isRemovedFromRoster, todayYmd } from '@/lib/services/studentTransferService';
import { TransferProgressButton } from '@/components/teacher/homeroom/transfer/TransferProgressButton';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { 
  Users2,
  CalendarOff,
  Backpack,
  Loader2,
  Send,
  AlertCircle,
  Calendar as CalendarIcon,
  User,
  Phone,
  FileText,
  AlertTriangle,
  Edit3,
  Camera,
  Users,
  Search,
  Check,
  X,
  Clock,
  ChevronDown,
  FolderOpen,
  MessageSquare
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getDocConfig, onOrgStructureUpdate } from '@/lib/services/settingsService';
import { checkHomeroomAccessPermission } from '@/lib/services/permissionService';
import { onMasterStudentsUpdate, updateMasterStudent, extractEnglishNameFromEmail } from '@/lib/services/masterStudentService';
import { findMasterStudentId } from '@/lib/students/masterStudentResolver';
import { getStudentFieldTripDays, getStudentAbsenceDays, createDocument, approveDocument } from '@/lib/services/documentService';
import { getApproversByGradeClass, getUserProfileByEmail } from '@/lib/services/userService';
import { getWorkingDaysCount, cn } from '@/lib/utils';
import { resizeStudentPhoto } from '@/lib/imageResize';
import { BatchPhotoModal } from '@/app/(app)/admin/students/batch-photo-modal';
import { MainLayout } from '@/components/layout/main-layout';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import { homeroomDataKey } from '@/lib/academicYear';

// 법적 기준: 신청서·결석계 대리작성 시에도 신청인/보호자 자리에 실제 인장(세로 타원형 막도장) 날인 자동 생성
function generateParentStampSignature(name: string): string {
  const escapeXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const chars = Array.from((name || '학부모').replace(/\s+/g, '')).slice(0, 5);
  const count = Math.max(1, chars.length);
  const fontSize = count <= 2 ? 20 : count === 3 ? 17 : count === 4 ? 14 : 11.5;
  const lineStep = count <= 2 ? 24 : count === 3 ? 19 : count === 4 ? 15.5 : 12.5;
  const centerY = 44;
  const startY = centerY - ((count - 1) * lineStep) / 2;

  const textElements = chars
    .map((ch, idx) => {
      const y = (startY + idx * lineStep).toFixed(1);
      return `<text x="28" y="${y}" font-family="'Batang', 'Gungsuh', 'Noto Serif KR', serif" font-size="${fontSize}" font-weight="900" fill="#c81e1e" text-anchor="middle" dominant-baseline="central">${escapeXml(ch)}</text>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="88" viewBox="0 0 56 88">
    <ellipse cx="28" cy="44" rx="22" ry="39" fill="none" stroke="#c81e1e" stroke-width="2.8"/>
    <ellipse cx="28" cy="44" rx="19" ry="36" fill="none" stroke="#c81e1e" stroke-width="0.7" opacity="0.45"/>
    ${textElements}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
import {
  onHomeroomAttendanceUpdate,
  getApprovedAbsenceStudentsForDate,
  lookupApprovedAbsence,
  saveHomeroomAttendanceAndSync,
  syncParentApplicationDatesToAttendance,
  type HomeroomAttendanceRecord,
  type HomeroomAttendanceStatus,
} from '@/lib/services/homeroomAttendanceSync';
import type { MasterStudent } from '@/lib/types/masterStudent';
import type { OrgStructure, DocConfig, Attachment } from '@/lib/types';
import { ClassManagementTab } from '@/components/teacher/homeroom/ClassManagementTab';
import { GradeMaterialsTab } from '@/components/teacher/homeroom/GradeMaterialsTab';
import { ParentCommunicationTab } from '@/components/teacher/homeroom/parent-communication/ParentCommunicationTab';
import { HomeroomAttendanceTab } from '@/components/teacher/homeroom/HomeroomAttendanceTab';
import { HomeroomProxyApplyForm } from '@/components/teacher/homeroom/HomeroomProxyApplyForm';
import type { DiseaseCategoryType } from '@/components/health/disease-surveillance/types';
import { EditHomeroomStudentDialog } from '@/components/teacher/homeroom/EditHomeroomStudentDialog';
import { BusUnassignConfirmDialog, type BusUnassignTarget } from '@/components/teacher/homeroom/BusUnassignConfirmDialog';
import { onRoutesUpdate } from '@/lib/kisbus/routes';
import { onBusesUpdate } from '@/lib/kisbus/buses';
import type { Route, Bus, DayOfWeek } from '@/lib/kisbus/types';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

// ─── 학급 키 정렬 및 라벨 포맷 헬퍼 ──────────────────────────────────────────

/**
 * 학급 키에서 정렬용 학년 순위(gradeRank)와 반 번호(classNum) 추출
 * - 유치원/K: gradeRank = 0 (초등 1학년 앞)
 * - 1~6학년: gradeRank = 1 ~ 6
 * - 7~12학년(중고등): gradeRank = 7 ~ 12
 * - 기타: gradeRank = 999
 */
function parseGradeAndClass(classKey: string): { gradeRank: number; gradeName: string; classNum: number } {
  const parts = classKey.split(/[-_\s]/).filter(Boolean);
  const rawGrade = parts[0] || '';
  const rawClass = parts[1] || '';

  let gradeRank = 999;
  let gradeName = rawGrade;

  // 1. 유치원 계열 (유치원, 유치원국화반, K 등)
  if (rawGrade.includes('유치') || rawGrade.toUpperCase() === 'K') {
    gradeRank = 0;
    gradeName = rawGrade;
  } else {
    // 2. 숫자 학년 추출 (예: '1', '1학년', '초등1')
    const match = rawGrade.match(/\d+/);
    if (match) {
      gradeRank = parseInt(match[0], 10);
      gradeName = `${gradeRank}학년`;
    }
  }

  // 반 번호 추출 (숫자 우선)
  const classMatch = rawClass.match(/\d+/);
  const classNum = classMatch ? parseInt(classMatch[0], 10) : (parseInt(rawClass, 10) || 0);

  return {
    gradeRank,
    gradeName,
    classNum,
  };
}

/**
 * 학급 키 오름차순 정렬 함수
 * 유치원(0) -> 1학년 -> 2학년 ... -> 6학년 -> 중등 순서
 * 동일 학년 내에서는 반 번호(1반 -> 2반 -> 3반 ...) 오름차순
 */
function compareClassKeys(a: string, b: string): number {
  const pa = parseGradeAndClass(a);
  const pb = parseGradeAndClass(b);

  // 1. 학년 순위 오름차순 (0: 유치원, 1~6: 초등 1~6학년)
  if (pa.gradeRank !== pb.gradeRank) {
    return pa.gradeRank - pb.gradeRank;
  }

  // 2. 학년명이 다른 경우 (예: 유치원 장미반 vs 유치원 국화반) 가나다순
  if (pa.gradeName !== pb.gradeName) {
    return pa.gradeName.localeCompare(pb.gradeName, 'ko');
  }

  // 3. 반 번호 오름차순
  if (pa.classNum !== pb.classNum) {
    return pa.classNum - pb.classNum;
  }

  return a.localeCompare(b, 'ko');
}

/**
 * 학급 키를 드롭다운 및 헤더에 표기하기 위한 라벨 포맷터
 * - '1-1' -> '1학년 1반'
 * - '유치원국화반-2' -> '유치원국화반 2반'
 * - '유치원-1' -> '유치원 1반'
 */
function formatClassLabel(classKey: string): string {
  if (!classKey) return '';
  const parts = classKey.split(/[-_\s]/).filter(Boolean);
  const g = parts[0] || '';
  const c = parts[1] || '';

  // 유치원 계열인 경우 '학년'을 붙이지 않고 자연스럽게 표시
  if (g.includes('유치') || g.toUpperCase() === 'K') {
    return c ? i18n.t('ui.kinder_class', { g, cls: c.replace(/반$/, '') }) : i18n.t('ui.kinder_class_only', { g });
  }

  // 숫자 학년인 경우
  const gNum = g.replace(/[^0-9]/g, '');
  const cNum = c.replace(/[^0-9]/g, '');
  if (gNum && cNum) {
    return i18n.t('ui.class_label', { grade: gNum, cls: cNum });
  }
  if (gNum) {
    return `${gNum}학년 ${c.replace(/반$/, '')}반`;
  }
  return classKey.replace('-', '학년 ') + (classKey.endsWith('반') ? '' : '반');
}

export default function TeacherHomeroomApplyPage() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [orgStructure, setOrgStructure] = useState<Partial<OrgStructure> | null>(null);
  const [allStudents, setAllStudents] = useState<MasterStudent[]>([]);
  const [docConfig, setDocConfig] = useState<Partial<DocConfig> | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 스쿨버스 요일별 하교 노선 실시간 구독 상태
  const [afternoonRoutes, setAfternoonRoutes] = useState<Route[]>([]);
  const [kisbuses, setKisbuses] = useState<Bus[]>([]);

  // 하교 버스 해제 확인 팝업 상태 (해제 처리 자체는 BusUnassignConfirmDialog 내부에서 수행)
  const [busUnassignTarget, setBusUnassignTarget] = useState<BusUnassignTarget | null>(null);

  // 문서 유형 (체험학습 신청서 vs 결석계)
  const [docCategory, setDocCategory] = useState<'field-trip' | 'absence'>('field-trip');

  // 상단 메인 탭: 'student-info' (학생 정보 확인) | 'proxy' (출결/체험학습 대리 작성) | 'class-management' (학급 관리) | 'grade-materials' (학년 자료 공유) | 'consultation' (학부모 상담)
  const [activeMainTab, setActiveMainTab] = useState<'student-info' | 'proxy' | 'class-management' | 'grade-materials' | 'consultation'>('student-info');
  const [isBatchPhotoOpen, setIsBatchPhotoOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editStudentForm, setEditStudentForm] = useState<Partial<MasterStudent>>({});
  const editPhotoInputRef = useRef<HTMLInputElement>(null);

  const handleStartEditStudent = (student: MasterStudent) => {
    const defaultEnName = student.nameEn || extractEnglishNameFromEmail(student.studentEmail || '');
    setEditStudentForm({
      ...student,
      studentId: student.studentId || student.id,
      name: student.nameKo || student.name || '',
      nameEn: defaultEnName,
      studentEmail: student.studentEmail || '',
      grade: String(student.grade || '1'),
      classNum: String(student.classNum || '1'),
      studentNum: String(student.studentNum || ''),
      gender: student.gender || 'Male',
      contact: student.contact || '',
      address: student.address || '',
      photoUrl: student.photoUrl || ''
    });
    setIsEditDialogOpen(true);
  };

  const handleEditPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resizedBase64 = await resizeStudentPhoto(file);
      setEditStudentForm(prev => ({ ...prev, photoUrl: resizedBase64 }));
      toast({ title: t('p.teacher.homeroom.7'), description: t('p.teacher.homeroom.8') });
    } catch (err) {
      console.error(err);
      toast({ title: t('p.teacher.homeroom.9'), description: t('p.teacher.homeroom.10'), variant: 'destructive' });
    }
  };

  const handleSaveEditStudent = async () => {
    if (!editStudentForm.studentId) return;
    try {
      await updateMasterStudent(editStudentForm.studentId, {
        name: editStudentForm.name,
        nameEn: editStudentForm.nameEn || '',
        grade: String(editStudentForm.grade || '1'),
        classNum: String(editStudentForm.classNum || '1'),
        studentNum: String(editStudentForm.studentNum || ''),
        gender: editStudentForm.gender,
        contact: editStudentForm.contact,
        address: editStudentForm.address,
        photoUrl: editStudentForm.photoUrl
      }, { source: 'homeroom' });
      setIsEditDialogOpen(false);
      toast({ title: t('p.teacher.homeroom.11'), description: t('p.teacher.homeroom.12') });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.parents_apply.AbsenceEditDialog.24'), description: t('p.teacher.homeroom.13'), variant: 'destructive' });
    }
  };

  // 선택된 학급 키 (예: "4-4")
  const [selectedClassKey, setSelectedClassKey] = useState<string>('');
  // 학급 관리·학부모 상담 데이터는 시스템 학년도별로 따로 저장 (예: 2027학년도 → "2027_4-4")
  const systemYear = useSystemAcademicYear();
  const classDataKey = homeroomDataKey(selectedClassKey, systemYear);
  // 선택된 학생 ID
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  // 신청일자/접수일자 (기본 오늘, 과거 일자 소급 수정 가능)
  const [applyDate, setApplyDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));

  // 공통 학생 정보
  const [studentName, setStudentName] = useState('');
  const [gradeClassNumber, setGradeClassNumber] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentSignature, setParentSignature] = useState('');

  // 1. 체험학습 신청서 폼 상태
  const [ftStartDate, setFtStartDate] = useState('');
  const [ftEndDate, setFtEndDate] = useState('');
  const [ftTotalDays, setFtTotalDays] = useState<number>(1);
  const [ftType, setFtType] = useState('가족동반여행');
  const [ftDestination, setFtDestination] = useState('');
  const [ftCompanionName, setFtCompanionName] = useState('');
  const [ftCompanionRelation, setFtCompanionRelation] = useState('부모');
  const [ftPurpose, setFtPurpose] = useState('');
  const [ftDetailedPlan, setFtDetailedPlan] = useState('');

  // 2. 결석계 폼 상태
  const [absStartDate, setAbsStartDate] = useState('');
  const [absEndDate, setAbsEndDate] = useState('');
  const [absTotalDays, setAbsTotalDays] = useState<number>(1);
  const [absType, setAbsType] = useState<'병결' | '미인정' | '기타' | '출석인정'>('병결');
  const [absReason, setAbsReason] = useState('');
  const [absDiseaseCategory, setAbsDiseaseCategory] = useState<DiseaseCategoryType>('단순질병');
  const [absDiseaseName, setAbsDiseaseName] = useState<string>('');
  const [teacherConfirmMethod, setTeacherConfirmMethod] = useState<'전화/문자' | '학부모 내교' | '가정방문' | '기타'>('전화/문자');
  const [teacherConfirmationContent, setTeacherConfirmationContent] = useState<string>('결석 사유와 동일함을 확인합니다.');
  const [medicalCertificateUrl, setMedicalCertificateUrl] = useState<string>('');
  const [medicalCertificateName, setMedicalCertificateName] = useState<string>('');
  const [proxyAttachments, setProxyAttachments] = useState<Attachment[]>([]);

  // 누적 통계
  const [accumulatedFtDays, setAccumulatedFtDays] = useState<number>(0);
  const [accumulatedAbsDays, setAccumulatedAbsDays] = useState<number>(0);

  // 학사일정 (공휴일 자동 제외)
  const academicCalConfig = docConfig?.academicCalendar;
  const semesterEvents = academicCalConfig?.events || [];

  // 연간 누계 자동 계산 기능 활성화 여부
  const enableCumulative = docConfig?.enableCumulativeStats !== false;

  // 데이터 로드 및 실시간 구독 (1.2초 안전 타이머로 무한 로딩 방어)
  useEffect(() => {
    let isMounted = true;

    // 안전 타이머: 네트워크 지연 시에도 1.2초 후 로딩 해제
    const safetyTimer = setTimeout(() => {
      if (isMounted) setLoading(false);
    }, 1200);

    getDocConfig()
      .then(cfg => { if (isMounted) setDocConfig(cfg); })
      .catch(err => console.error('[Homeroom] getDocConfig error:', err));

    const unsubOrg = onOrgStructureUpdate(org => {
      if (isMounted) setOrgStructure(org);
    });

    const unsubStudents = onMasterStudentsUpdate(students => {
      if (isMounted) {
        setAllStudents(students || []);
        setLoading(false);
      }
    });

    const unsubRoutes = onRoutesUpdate(routes => {
      if (isMounted) {
        setAfternoonRoutes(routes.filter(r => r.type === 'Afternoon'));
      }
    });

    const unsubBuses = onBusesUpdate(buses => {
      if (isMounted) setKisbuses(buses);
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      unsubOrg();
      unsubStudents();
      unsubRoutes();
      unsubBuses();
    };
  }, []);

  // 현재 로그인한 교사가 담당하는 반 목록 계산
  const myHomeroomKeys = useMemo(() => {
    if (!user?.email || !orgStructure?.homerooms) return [];
    const normalizedEmail = user.email.trim().toLowerCase();
    const keys: string[] = [];

    Object.entries(orgStructure.homerooms).forEach(([classKey, teacherEmail]) => {
      if (teacherEmail && teacherEmail.trim().toLowerCase() === normalizedEmail) {
        keys.push(classKey);
      }
    });

    return keys.sort(compareClassKeys);
  }, [user?.email, orgStructure]);

  // 권한 판별: 학급 담임, 학생출결 담당자, 시스템 설정 담당자
  const homeroomPermissions = useMemo(() => {
    return checkHomeroomAccessPermission(user?.email, profile, orgStructure);
  }, [user?.email, profile, orgStructure]);

  // 전교 학급 접근 권한 여부: 학생출결 담당자 또는 시스템 설정 담당자만 모든 학년/학급 접근 가능
  const canAccessAllClasses = homeroomPermissions.canAccessAllClasses;

  // 선택 가능한 반 목록:
  // - 학생출결 담당자 및 시스템 설정 담당자: 전교 모든 학급 선택 가능
  // - 학급 담임 교사: 본인의 담당 학급(myHomeroomKeys)만 엄격 격리 선택 가능
  const availableClassKeys = useMemo(() => {
    if (canAccessAllClasses) {
      const set = new Set<string>();
      if (orgStructure?.homerooms) {
        Object.keys(orgStructure.homerooms).forEach(k => set.add(k));
      }
      allStudents.forEach(s => {
        if (s.grade && s.classNum) set.add(`${s.grade}-${s.classNum}`);
      });
      return Array.from(set).sort(compareClassKeys);
    }
    return myHomeroomKeys.sort(compareClassKeys);
  }, [canAccessAllClasses, myHomeroomKeys, orgStructure, allStudents]);

  // 기본 반 자동 지정
  useEffect(() => {
    if (!selectedClassKey && availableClassKeys.length > 0) {
      setSelectedClassKey(availableClassKeys[0]);
    }
  }, [availableClassKeys, selectedClassKey]);

  // 선택된 반에 속한 학생 목록 (유치원 및 초등 학년 모두 안전 매칭)
  const classStudents = useMemo(() => {
    if (!selectedClassKey) return [];
    const rosterToday = todayYmd();
    const parts = selectedClassKey.split(/[-_\s]/).filter(Boolean);
    const targetGrade = parts[0] || '';
    const targetClass = parts[1] || '';

    const targetGNum = parseInt(targetGrade.replace(/[^0-9]/g, ''), 10);
    const targetCNum = parseInt(targetClass.replace(/[^0-9]/g, ''), 10);

    return allStudents.filter(s => {
      // 전출 신청 학생은 예정일(확정일)까지 명단에 남는다 (출석은 전출하는 날까지 입력)
      if (s.status === 'graduated' || isRemovedFromRoster(s, rosterToday)) return false;
      const sGrade = String(s.grade || '').trim();
      const sClass = String(s.classNum || '').trim();

      // 1. 문자열 완전 일치 (예: 유치원국화반-2)
      if (sGrade === targetGrade && sClass === targetClass) return true;

      // 2. 숫자 학년/반 일치 (예: 1-1, 5-3)
      const sGNum = parseInt(sGrade.replace(/[^0-9]/g, ''), 10);
      const sCNum = parseInt(sClass.replace(/[^0-9]/g, ''), 10);
      if (!isNaN(targetGNum) && !isNaN(sGNum) && targetGNum === sGNum && !isNaN(targetCNum) && !isNaN(sCNum) && targetCNum === sCNum) {
        const isTargetKind = targetGrade.includes('유치') || targetGrade.toUpperCase() === 'K';
        const isSKind = sGrade.includes('유치') || sGrade.toUpperCase() === 'K';
        if (isTargetKind !== isSKind) return false;
        return true;
      }

      return false;
    }).sort((a, b) => (Number(a.studentNum) || 0) - (Number(b.studentNum) || 0));
  }, [selectedClassKey, allStudents]);

  // ─── 학생별 요일별 하교 버스 맵 ────────────────────────────────────────────
  // key: studentId, value: { dayOfWeek: { busNo, routeId } }
  const studentAfternoonBusMap = useMemo(() => {
    const DAY_ORDER: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const busMap = new Map<string, string>(); // busId -> busNo
    kisbuses.forEach(b => { if (b.name) busMap.set(b.id, b.name); });

    const result = new Map<string, Record<DayOfWeek, { busNo: string; routeId: string } | null>>();
    const studentIds = new Set<string>(
      classStudents.map(s => (s.studentId || s.id || '') as string).filter(Boolean)
    );

    studentIds.forEach(sid => {
      const dayRecord: Record<DayOfWeek, { busNo: string; routeId: string } | null> = {
        Monday: null, Tuesday: null, Wednesday: null, Thursday: null, Friday: null, Saturday: null,
      };
      DAY_ORDER.forEach(day => {
        const route = afternoonRoutes.find(r =>
          r.dayOfWeek === day &&
          r.seating.some(seat => seat.studentId === sid)
        );
        if (route) {
          const busNo = busMap.get(route.busId) || route.busId;
          dayRecord[day] = { busNo, routeId: route.id };
        }
      });
      result.set(sid as string, dayRecord);
    });

    return result;
  }, [afternoonRoutes, kisbuses, classStudents]);

  // ─── 오늘 출석부 연동 상태 ──────────────────────────────────────────────────
  const [attendanceDate, setAttendanceDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [homeroomAttendanceRecords, setHomeroomAttendanceRecords] = useState<HomeroomAttendanceRecord[]>([]);
  const [approvedAbsenceMap, setApprovedAbsenceMap] = useState<Map<string, { status: 'ABSENT'; reason: string; source: 'auto_field_trip' | 'auto_absence' }>>(new Map());
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);

  // 검색어에 따른 학생 필터링
  const searchFilteredStudents = useMemo(() => {
    if (!studentSearchQuery.trim()) return [];
    const q = studentSearchQuery.trim().toLowerCase();
    return classStudents.filter((s) => {
      const name = (s.nameKo || s.name || '').toLowerCase();
      const num = String(s.studentNum || '');
      const email = (s.studentEmail || '').toLowerCase();
      return name.includes(q) || num === q || email.includes(q);
    });
  }, [classStudents, studentSearchQuery]);

  // 날짜 변경 감지 및 실시간 일일 출석 구독
  useEffect(() => {
    if (!selectedClassKey) return;
    const unsub = onHomeroomAttendanceUpdate(attendanceDate, selectedClassKey, (records) => {
      setHomeroomAttendanceRecords(records || []);
    });
    return () => unsub();
  }, [attendanceDate, selectedClassKey]);

  // 날짜 또는 학급 변경 시 승인된 결석/체험학습 결재 문서 자동 조회 및 반영
  useEffect(() => {
    if (!selectedClassKey) return;
    let isCurrent = true;
    getApprovedAbsenceStudentsForDate(attendanceDate, selectedClassKey).then((map) => {
      if (isCurrent) {
        setApprovedAbsenceMap(map);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [attendanceDate, selectedClassKey]);

  // 학생별 최종 출결 상태 및 사유 산출 맵
  const effectiveAttendanceMap = useMemo(() => {
    const map = new Map<string, { status: HomeroomAttendanceStatus; reason?: string; source: string }>();

    // 1단계: 승인된 결석/체험학습 문서가 있는 경우 자동 '결석'
    classStudents.forEach((student) => {
      const sId = student.studentId || student.id || '';
      if (!sId) return;
      const sName = (student.nameKo || student.name || '').trim();
      const approved = lookupApprovedAbsence(approvedAbsenceMap, sName, student.studentNum, student.studentId || student.id);
      if (approved) {
        map.set(sId, {
          status: 'ABSENT',
          reason: approved.reason,
          source: approved.source,
        });
      }
    });

    // 2단계: 담임 교사가 수동으로 변경한 레코드가 있다면 우선 적용
    homeroomAttendanceRecords.forEach((r) => {
      // 공통 학생 키가 있으면 키로 (옛 기록 중 학부모 계정 ID 등으로 저장된 것도 학생에 연결됨)
      const recordKey = r.masterStudentId || r.studentId;
      if (recordKey) {
        map.set(recordKey, {
          status: r.status,
          reason: r.reason,
          source: r.source,
        });
      }
    });

    return map;
  }, [classStudents, approvedAbsenceMap, homeroomAttendanceRecords]);

  // 출결 상태 변경 및 스쿨버스/방과후 자동 동기화 핸들러
  const handleAttendanceChange = async (student: MasterStudent, newStatus: HomeroomAttendanceStatus) => {
    const sId = student.studentId || student.id || '';
    if (!sId) return;
    const sName = (student.nameKo || student.name || '').trim();

    try {
      const res = await saveHomeroomAttendanceAndSync({
        date: attendanceDate,
        studentId: sId,
        studentName: sName,
        gradeClass: selectedClassKey,
        status: newStatus,
        source: 'manual',
        updatedBy: user?.email || '',
      });

      if (res.success) {
        toast({
          title: t('p.teacher.homeroom.16'),
          description: `${sName} 학생: [${newStatus === 'ATTEND' ? t('teacher_afterschool.mark_attend') : newStatus === 'ABSENT' ? t('teacher_afterschool.mark_absent') : newStatus === 'EARLY_LEAVE' ? t('p.teacher.duty.85') : t('p.teacher.homeroom.17')}] (스쿨버스/방과후 자동 동기화)`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: t('p.teacher.homeroom.18'),
          description: res.error || t('c.batch_document_print_modal.13'),
        });
      }
    } catch (err) {
      console.error('Attendance change error:', err);
    }
  };

  // 모바일 원터치 출결 순환 변경 (출석 -> 결석 -> 조퇴 -> 개별하교 -> 출석)
  const cycleAttendanceStatus = (student: MasterStudent, currentStatus: HomeroomAttendanceStatus) => {
    const order: HomeroomAttendanceStatus[] = ['ATTEND', 'ABSENT', 'EARLY_LEAVE', 'INDIVIDUAL_DISMISSAL'];
    const nextIdx = (order.indexOf(currentStatus) + 1) % order.length;
    handleAttendanceChange(student, order[nextIdx]);
  };

  // 학생 검색 및 해당 행으로 자동 스크롤 이동
  const handleSearchSelectStudent = (targetStudentId: string) => {
    setHighlightedStudentId(targetStudentId);
    setStudentSearchQuery('');

    setTimeout(() => {
      const rowElem = document.getElementById(`student-row-mobile-${targetStudentId}`) || document.getElementById(`student-row-${targetStudentId}`);
      if (rowElem) {
        rowElem.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);

    // 3초 후 강조 해제
    setTimeout(() => {
      setHighlightedStudentId((prev) => (prev === targetStudentId ? null : prev));
    }, 3000);
  };

  // 학생 선택 시 자동 입력 처리
  const handleSelectStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    const s = classStudents.find(item => (item.studentId || item.id || item.studentEmail) === studentId);
    if (s) {
      setStudentName(s.name || '');
      const gcn = `${s.grade}-${s.classNum}-${s.studentNum || 1}`;
      setGradeClassNumber(gcn);
      setParentPhone(s.emergencyContact || s.contact || '');
      const defaultParentName = s.parentName?.trim() || '';
      setParentName(defaultParentName);
      setFtCompanionName(defaultParentName);
      setParentSignature('');

      // 학생 구글 계정 프로필에서 학부모가 설정한 실제 전자서명 및 이름 비동기 조회
      if (s.studentEmail) {
        getUserProfileByEmail(s.studentEmail).then(uProfile => {
          if (uProfile) {
            if (uProfile.parentName) {
              setParentName(uProfile.parentName);
              setFtCompanionName(uProfile.parentName);
            }
            if (uProfile.parentSignature) {
              setParentSignature(uProfile.parentSignature);
            }
          }
        }).catch(err => console.warn('[Homeroom] getUserProfile error:', err));
      }

      // 누적 일수 로드
      const currentYearStr = new Date().getFullYear().toString();
      getStudentFieldTripDays(s.name, gcn, currentYearStr).then(days => setAccumulatedFtDays(days));
      getStudentAbsenceDays(s.name, gcn, currentYearStr).then(days => setAccumulatedAbsDays(days));
    }
  };

  // 체험학습 총 일수 자동 계산 (공휴일/휴업일 제외)
  useEffect(() => {
    if (ftStartDate && ftEndDate) {
      const days = getWorkingDaysCount(ftStartDate, ftEndDate, semesterEvents);
      setFtTotalDays(Math.max(days, 1));
    }
  }, [ftStartDate, ftEndDate, semesterEvents]);

  // 결석계 총 일수 자동 계산 (공휴일/휴업일 제외)
  useEffect(() => {
    if (absStartDate && absEndDate) {
      const days = getWorkingDaysCount(absStartDate, absEndDate, semesterEvents);
      setAbsTotalDays(Math.max(days, 1));
    }
  }, [absStartDate, absEndDate, semesterEvents]);

  // 제출 및 바로 결재 처리
  const handleSubmitAndApprove = async () => {
    if (!user || !profile) {
      toast({ variant: 'destructive', title: t('p.teacher.homeroom.19'), description: t('p.teacher.homeroom.20') });
      return;
    }

    if (!selectedStudentId || !studentName) {
      toast({ variant: 'destructive', title: t('p.teacher.homeroom.21'), description: t('p.teacher.homeroom.22') });
      return;
    }

    if (docCategory === 'field-trip') {
      if (!ftStartDate || !ftEndDate) {
        toast({ variant: 'destructive', title: t('p.teacher.homeroom.23'), description: t('p.teacher.homeroom.24') });
        return;
      }
      if (!ftDestination.trim()) {
        toast({ variant: 'destructive', title: t('p.teacher.homeroom.25'), description: t('p.teacher.homeroom.26') });
        return;
      }
    } else {
      if (!absStartDate || !absEndDate) {
        toast({ variant: 'destructive', title: t('p.teacher.homeroom.23'), description: t('p.teacher.homeroom.27') });
        return;
      }
      if (!absReason.trim()) {
        toast({ variant: 'destructive', title: t('p.teacher.homeroom.28'), description: t('c.parents_apply.AbsenceEditDialog.20') });
        return;
      }
    }

    if (!applyDate || !/^\d{4}-\d{2}-\d{2}$/.test(applyDate)) {
      toast({ variant: 'destructive', title: t('p.teacher.homeroom.29'), description: t('p.teacher.homeroom.30') });
      document.getElementById('proxy-apply-date')?.focus();
      return;
    }
    if (applyDate > format(new Date(), 'yyyy-MM-dd')) {
      toast({ variant: 'destructive', title: t('p.teacher.homeroom.31'), description: t('p.teacher.homeroom.32') });
      document.getElementById('proxy-apply-date')?.focus();
      return;
    }

    if (!parentName?.trim() || parentName.trim() === `${studentName} 학부모`) {
      toast({
        variant: 'destructive',
        title: t('p.teacher.homeroom.33'),
        description: t('p.teacher.homeroom.34')
      });
      return;
    }

    if (!profile.signature) {
      toast({ 
        variant: 'destructive', 
        title: t('p.teacher.homeroom.35'), 
        description: t('p.teacher.homeroom.36') 
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const [gStr, cStr] = selectedClassKey.split('-');
      // 학급별 결재선 획득 (담임, 부장, 교감, 교장)
      const approvers = await getApproversByGradeClass(gStr, cStr);
      
      const isFieldTrip = docCategory === 'field-trip';
      const docTitle = isFieldTrip 
        ? `[대리작성] 교외체험학습 신청서 (${studentName}, ${gradeClassNumber})`
        : `[대리작성] 결석계 (${studentName}, ${gradeClassNumber})`;

      // 법적 기준: 신청서·결석계 서류상 신청인은 무조건 학부모 (담임 교사 서명·이름 원천 차단)
      const resolvedParentName = parentName.trim();
      const resolvedParentSignature = parentSignature || generateParentStampSignature(resolvedParentName);

      const parentFormData: any = isFieldTrip ? {
        type: 'field-trip',
        studentName,
        gradeClassNumber,
        phone: parentPhone,
        tripPeriod: {
          startDate: ftStartDate,
          endDate: ftEndDate,
          totalDays: ftTotalDays
        },
        cumulativeDays: accumulatedFtDays,
        tripType: ftType,
        destination: ftDestination,
        companionName: ftCompanionName,
        companionRelation: ftCompanionRelation,
        purpose: ftPurpose || '가족 체험학습 및 문화 탐방',
        detailedPlan: ftDetailedPlan || '일자별 현지 문화 체험 및 학습 활동',
        applyDate: applyDate,
        isProxyByTeacher: true,
        proxyTeacherName: profile.name,
        proxyTeacherEmail: profile.email,
        // 법적으로 신청서의 서명자는 학부모 — 학부모 성명 및 서명 날인
        proxyParentName: resolvedParentName,
        proxyParentSignature: resolvedParentSignature,
      } : {
        type: 'absence',
        studentName,
        gradeClassNumber,
        absencePeriod: {
          startDate: absStartDate,
          endDate: absEndDate,
          totalDays: absTotalDays
        },
        absenceType: absType,
        absenceReason: absReason,
        ...(absType === '병결' && absDiseaseCategory ? { diseaseCategory: absDiseaseCategory } : {}),
        ...(absType === '병결' && absDiseaseName ? { diseaseName: absDiseaseName } : {}),
        teacherConfirmMethod,
        teacherConfirmDate: applyDate,
        confirmationContent: teacherConfirmationContent.trim() || '결석 사유와 동일함을 확인합니다.',
        teacherConfirmedAt: new Date().toISOString(),
        applyDate: applyDate,
        isProxyByTeacher: true,
        proxyTeacherName: profile.name,
        proxyTeacherEmail: profile.email,
        // 법적으로 결석계의 서명자는 학부모 — 학부모 성명 및 서명 날인
        proxyParentName: resolvedParentName,
        proxyParentSignature: resolvedParentSignature,
      };

      // 공통 학생 키(통합학생계정 문서 ID)를 신청서에 함께 저장 → 출결·방과후·버스 연동이 이름이 아닌 키로 동작
      const proxyStudent = classStudents.find(item => (item.studentId || item.id || item.studentEmail) === selectedStudentId);
      const proxyMasterStudentId = await findMasterStudentId({
        masterStudentId: selectedStudentId,
        email: proxyStudent?.studentEmail,
        name: studentName,
        grade: gStr,
        classNum: cStr,
        studentNum: proxyStudent?.studentNum,
      });
      if (proxyMasterStudentId) parentFormData.masterStudentId = proxyMasterStudentId;

      const finalAttachments: any[] = [...proxyAttachments];
      if (finalAttachments.length === 0 && medicalCertificateUrl) {
        finalAttachments.push({
          name: medicalCertificateName || '소견서_진료확인서.jpg',
          data: medicalCertificateUrl
        });
      }
      if (!isFieldTrip && finalAttachments.length > 0) {
        parentFormData.medicalCertificateUrl = finalAttachments[0].data;
        parentFormData.medicalCertificateName = finalAttachments[0].name;
        parentFormData.medicalCertificateSubmitted = true;
        parentFormData.attachments = finalAttachments;
      }

      // 1. 기안문서 생성 — 법적 기준에 따라 신청인 명의는 학부모로 등록 (담임 교사는 결재선에서만 승인자로 서명)
      const createRes = await createDocument({
        title: docTitle,
        content: `<p>담임 교사(${profile.name})가 학생(${studentName})을 대리하여 작성한 신청서입니다. (법적 신청인: ${resolvedParentName})</p>`,
        docType: 'parent',
        category: 'general',
        approvers: approvers,
        attachments: finalAttachments,
        parentFormData,
        publishStatus: '비공개',
        // 대리작성 시 서류 상 신청인은 학부모 — 학부모 이름과 서명(날인) 강제 바인딩
        _overrideRequesterName: resolvedParentName,
        _overrideRequesterSignature: resolvedParentSignature,
      } as any, user.uid, profile);

      if (!createRes.success || !createRes.docId) {
        throw new Error(createRes.error || t('p.teacher.homeroom.43'));
      }

      const docId = createRes.docId;

      // 2. 담임 본인 결재 즉시 완료 처리
      const updateData: any = {
        applyDate: applyDate
      };
      if (!isFieldTrip) {
        updateData.absenceType = absType;
        updateData.teacherConfirmMethod = teacherConfirmMethod;
        updateData.teacherConfirmDate = applyDate;
        updateData.confirmationContent = teacherConfirmationContent.trim() || '결석 사유와 동일함을 확인합니다.';
        updateData.teacherConfirmedAt = new Date().toISOString();
      }

      const approveRes = await approveDocument(docId, profile, updateData, applyDate);
      if (!approveRes.success) {
        throw new Error(approveRes.error || t('p.teacher.homeroom.44'));
      }

      // 3. 출석부(homeroom_daily_attendance) 및 스쿨버스/방과후에 즉시 결석 자동 반영 (전체 신청 기간)
      try {
        await syncParentApplicationDatesToAttendance(
          parentFormData,
          user?.email || profile.email || '담임 대리작성',
          proxyMasterStudentId || selectedStudentId
        );
      } catch (syncErr) {
        console.warn('[Homeroom] 대리작성 출석부 즉시 동기화 알림:', syncErr);
      }

      toast({
        title: t('p.teacher.homeroom.46'),
        description: t('p.teacher.homeroom.47', { studentName })
      });

      // 문서 상세 보기로 이동
      router.push(`/documents/${docId}`);
    } catch (err: any) {
      console.error('대리 작성 오류:', err);
      toast({
        variant: 'destructive',
        title: t('p.teacher.homeroom.48'),
        description: err.message || t('admin.new_applications.acknowledge_error')
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <MainLayout title={t('p.teacher.homeroom.49')}>
        <div className="flex h-[50vh] items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  // 학급 담임, 학생출결 담당자, 시스템 설정 담당자가 아닌 경우 접근 차단 안내
  if (availableClassKeys.length === 0 && !homeroomPermissions.canAccess) {
    return (
      <MainLayout title={t('p.teacher.homeroom.49')}>
        <div className="max-w-xl mx-auto my-12 p-6 bg-amber-50 border border-amber-200 rounded-2xl text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
          <h2 className="text-lg font-bold text-amber-900">{t('p.teacher.homeroom.50')}</h2>
          <p className="text-xs text-amber-700 leading-relaxed">
            {t('p.teacher.homeroom.51', { email: user?.email })}
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout 
      title={
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{t('p.teacher.homeroom.52')}</span>
          {canAccessAllClasses ? (
            <Badge variant="secondary" className="bg-amber-100 text-amber-900 border-amber-200 text-[10px] font-bold px-1.5 py-0.2 shrink-0">
              {t('p.teacher.homeroom.53')}
            </Badge>
          ) : homeroomPermissions.isHomeroomTeacher ? (
            <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 text-[10px] font-semibold px-1.5 py-0.2 shrink-0">
              {t('p.teacher.homeroom.54')}
            </Badge>
          ) : null}
          {selectedClassKey && (
            <Badge variant="outline" className="bg-blue-50 text-[#0E6EB8] border-blue-200 text-[11px] font-black px-2 py-0.5 rounded-full shrink-0 shadow-2xs">
              {formatClassLabel(selectedClassKey)}
            </Badge>
          )}
          {selectedClassKey && (
            <TransferProgressButton allStudents={allStudents} classKey={selectedClassKey} userEmail={user?.email || undefined} />
          )}
        </div>
      } 
      contentClassName="px-1.5 sm:px-3 pb-1.5 sm:pb-3 pt-0 font-body flex flex-col"
    >
      <div className="w-full flex flex-col space-y-1.5 sm:space-y-2">
      {/* 상단 탭 네비게이션 및 고정 헤더 섹션 */}
      <Tabs value={activeMainTab} onValueChange={(val: any) => setActiveMainTab(val)} className="w-full flex flex-col space-y-1.5 sm:space-y-2">
        {/* 상단 고정 영역: 5대 탭 + (출석부 탭일 때) 출석부 카드 헤더 */}
        <div className="shrink-0 z-30 bg-background pt-1.5 sm:pt-3 pb-1 sm:pb-2 space-y-1.5 sm:space-y-2 sticky top-0">
          {/* 5대 탭 네비게이션 */}
          <TabsList className="grid grid-cols-5 w-full bg-slate-100 p-1 rounded-xl gap-0.5 sm:gap-1 h-auto shadow-2xs">
            <TabsTrigger value="student-info" className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-bold data-[state=active]:shadow-xs">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('teacher_afterschool.tab_attendance')}</span>
              <span className="hidden sm:inline text-[11px] opacity-75">({classStudents.length})</span>
            </TabsTrigger>
            <TabsTrigger value="proxy" className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-bold data-[state=active]:shadow-xs">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('p.teacher.homeroom.55')}</span>
            </TabsTrigger>
            <TabsTrigger value="class-management" className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-bold data-[state=active]:shadow-xs">
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('p.teacher.homeroom.56')}</span>
            </TabsTrigger>
            <TabsTrigger value="grade-materials" className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-bold data-[state=active]:shadow-xs">
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('p.teacher.homeroom.57')}</span>
            </TabsTrigger>
            <TabsTrigger value="consultation" className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-bold text-indigo-900 data-[state=active]:bg-white data-[state=active]:text-indigo-700 data-[state=active]:shadow-xs">
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('p.teacher.homeroom.58')}</span>
            </TabsTrigger>
          </TabsList>

          {/* 출석부 탭일 때 함께 고정되는 출석부 헤더 (학급 출석부 타이틀, 날짜, 학급선택, 사진등록, 검색창) */}
          {activeMainTab === 'student-info' && (
            <div className="rounded-xl border border-slate-200/80 shadow-xs bg-white p-2.5 sm:p-3.5 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-sm sm:text-base font-bold text-slate-800 truncate">
                    {selectedClassKey ? t('p.teacher.homeroom.60', { v: formatClassLabel(selectedClassKey) }) : t('teacher_afterschool.tab_attendance')} {' '}{t('p.teacher.homeroom.59', { length: classStudents.length })}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* 날짜 선택 (출석 기준일) */}
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5">
                    <CalendarIcon className="w-3 h-3 text-slate-500 shrink-0" />
                    <Input
                      type="date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      className="h-6 w-[115px] text-xs font-bold border-none bg-transparent p-0 shadow-none focus-visible:ring-0"
                    />
                  </div>

                  {/* 학급 선택 */}
                  {availableClassKeys.length > 1 && (
                    <div className="flex items-center gap-1">
                      <Select value={selectedClassKey} onValueChange={setSelectedClassKey}>
                        <SelectTrigger className="h-7 text-xs min-w-[95px] w-auto font-semibold bg-white px-2">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-64">
                          {availableClassKeys.map(k => (
                            <SelectItem key={k} value={k} className="text-xs font-medium">
                              {formatClassLabel(k)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* 사진 일괄 등록 */}
                  <Button 
                    type="button"
                    size="sm" 
                    onClick={() => setIsBatchPhotoOpen(true)}
                    className="h-7 text-xs px-2 font-bold whitespace-nowrap bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs cursor-pointer"
                  >
                    <Camera className="w-3 h-3 mr-1" />
                    <span>{t('p.teacher.homeroom.61')}</span>
                  </Button>
                </div>
              </div>

              {/* 반 내부 학생 검색창 */}
              <div className="relative">
                <div className="relative max-w-sm">
                  <Search className="w-3 h-3 absolute left-2.5 top-2 text-slate-400" />
                  <Input
                    type="search"
                    placeholder={t('p.teacher.homeroom.62')}
                    value={studentSearchQuery}
                    onChange={(e) => setStudentSearchQuery(e.target.value)}
                    className="h-7 pl-7 text-xs bg-slate-50/70 border-slate-200 rounded-lg focus-visible:bg-white"
                  />
                </div>
                {/* 검색 결과 드롭다운 */}
                {searchFilteredStudents.length > 0 && (
                  <div className="absolute z-30 left-0 top-full mt-1 w-72 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden py-1 max-h-56 overflow-y-auto overscroll-contain">
                    {searchFilteredStudents.map((st) => {
                      const stId = st.studentId || st.id || '';
                      if (!stId) return null;
                      return (
                        <div
                          key={stId}
                          onClick={() => handleSearchSelectStudent(stId)}
                          className="px-3 py-2 text-xs hover:bg-indigo-50 cursor-pointer flex items-center justify-between border-b border-slate-50 last:border-none"
                        >
                          <span className="font-bold text-slate-800">
                            {st.studentNum ? t('p.teacher.homeroom.63', { studentNum: st.studentNum }) : ''}{st.name}
                          </span>
                          <span className="text-[11px] text-indigo-600 font-medium">{t('p.teacher.homeroom.64')}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 대리작성 탭일 때 함께 고정되는 상단 컨트롤 (학급/학생/날짜 3개 버튼 + 서식 탭) */}
          {activeMainTab === 'proxy' && (
            <div className="space-y-1.5">
              {/* 1. 대상 학생 지정 (학급, 학생 한 줄 배치) — 문서 작성일은 하단 법적 신청인 영역에서 지정 */}
              <div className="rounded-xl border border-slate-200/80 shadow-xs bg-white p-2 sm:p-2.5 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  {/* 학급 선택 */}
                  <Select value={selectedClassKey} onValueChange={(val) => { setSelectedClassKey(val); setSelectedStudentId(''); }}>
                    <SelectTrigger className="h-8 sm:h-9 text-xs font-bold bg-white px-2 truncate">
                      <SelectValue placeholder={t('p.teacher.homeroom.65')} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableClassKeys.map(key => (
                        <SelectItem key={key} value={key} className="text-xs font-medium">
                          {formatClassLabel(key)} {myHomeroomKeys.includes(key) ? t('p.teacher.homeroom.66') : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* 학생 선택 */}
                  <Select value={selectedStudentId} onValueChange={handleSelectStudent}>
                    <SelectTrigger className="h-8 sm:h-9 text-xs font-bold bg-white px-2 truncate">
                      <SelectValue placeholder={classStudents.length === 0 ? t('no_students') : t('select_student')} />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {classStudents.map(st => {
                        const valKey = st.studentId || st.id || st.studentEmail;
                        return (
                          <SelectItem key={valKey} value={valKey} className="text-xs">
                            {st.studentNum ? t('p.teacher.homeroom.63', { studentNum: st.studentNum }) : ''}{st.name}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* 선택 학생 상세 요약 */}
                {selectedStudentId && (
                  <div className="p-1.5 sm:p-2 bg-indigo-50/70 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-1 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Badge className="bg-indigo-600 text-white font-bold text-[10px] px-1.5 py-0">
                        {t('p.teacher.homeroom.67')}
                      </Badge>
                      <span className="font-bold text-indigo-950 text-xs">{studentName}</span>
                      <span className="text-indigo-800 text-[11px]">({gradeClassNumber})</span>
                      {parentPhone && <span className="text-slate-600 text-[11px]">· {parentPhone}</span>}
                    </div>

                    {enableCumulative && (
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                        <span>{t('p.teacher.homeroom.68')}{' '} <strong className="text-indigo-700 font-bold">{t('p.teacher.homeroom.69', { accumulatedFtDays })}</strong></span>
                        <span>{t('p.teacher.homeroom.70')}{' '} <strong className="text-rose-600 font-bold">{t('p.teacher.homeroom.71', { accumulatedAbsDays })}</strong></span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. 교외체험학습 신청서 / 결석계 서식 탭 */}
              <Tabs value={docCategory} onValueChange={(val) => setDocCategory(val as any)} className="w-full">
                <TabsList className="grid grid-cols-2 w-full bg-slate-100 p-1 rounded-xl h-auto shadow-2xs">
                  <TabsTrigger value="field-trip" className="text-xs font-bold py-1.5 gap-1.5 data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-xs">
                    <Backpack className="w-3.5 h-3.5" />
                    <span>{t('parents.apply.tab_fieldtrip')}</span>
                  </TabsTrigger>
                  <TabsTrigger value="absence" className="text-xs font-bold py-1.5 gap-1.5 data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-xs">
                    <CalendarOff className="w-3.5 h-3.5" />
                    <span>{t('parents.apply.tab_absence')}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}
        </div>

        {/* 탭 1: 출결/체험학습 대리 작성 */}
        <TabsContent value="proxy" className="data-[state=active]:flex data-[state=active]:flex-1 data-[state=active]:min-h-0 data-[state=active]:flex-col data-[state=inactive]:hidden m-0 space-y-0">
          <HomeroomProxyApplyForm
            docCategory={docCategory}
            isSubmitting={isSubmitting}
            selectedStudentId={selectedStudentId}
            onSubmit={handleSubmitAndApprove}
            applyDate={applyDate}
            setApplyDate={setApplyDate}
            parentName={parentName}
            setParentName={setParentName}
            parentSignature={parentSignature}
            medicalCertificateUrl={medicalCertificateUrl}
            medicalCertificateName={medicalCertificateName}
            onCertificateChange={(url, name) => {
              setMedicalCertificateUrl(url || '');
              setMedicalCertificateName(name || '');
            }}
            attachments={proxyAttachments}
            onAttachmentsChange={setProxyAttachments}
            ftStartDate={ftStartDate}
            setFtStartDate={setFtStartDate}
            ftEndDate={ftEndDate}
            setFtEndDate={setFtEndDate}
            ftTotalDays={ftTotalDays}
            ftType={ftType}
            setFtType={setFtType}
            ftDestination={ftDestination}
            setFtDestination={setFtDestination}
            ftCompanionName={ftCompanionName}
            setFtCompanionName={setFtCompanionName}
            ftCompanionRelation={ftCompanionRelation}
            setFtCompanionRelation={setFtCompanionRelation}
            ftPurpose={ftPurpose}
            setFtPurpose={setFtPurpose}
            ftDetailedPlan={ftDetailedPlan}
            setFtDetailedPlan={setFtDetailedPlan}
            absStartDate={absStartDate}
            setAbsStartDate={setAbsStartDate}
            absEndDate={absEndDate}
            setAbsEndDate={setAbsEndDate}
            absTotalDays={absTotalDays}
            absType={absType}
            setAbsType={setAbsType}
            absReason={absReason}
            setAbsReason={setAbsReason}
            absDiseaseCategory={absDiseaseCategory}
            setAbsDiseaseCategory={setAbsDiseaseCategory}
            absDiseaseName={absDiseaseName}
            setAbsDiseaseName={setAbsDiseaseName}
            teacherConfirmMethod={teacherConfirmMethod}
            setTeacherConfirmMethod={setTeacherConfirmMethod}
            teacherConfirmationContent={teacherConfirmationContent}
            setTeacherConfirmationContent={setTeacherConfirmationContent}
          />
        </TabsContent>

        {/* 탭 2: 학생 정보 확인 (학급 학생 전용 뷰 및 일일 출석부) */}
        <TabsContent value="student-info" className="data-[state=active]:flex data-[state=active]:flex-1 data-[state=active]:min-h-0 data-[state=active]:flex-col data-[state=inactive]:hidden m-0 space-y-0">
          <HomeroomAttendanceTab
            classStudents={classStudents}
            effectiveAttendanceMap={effectiveAttendanceMap}
            highlightedStudentId={highlightedStudentId}
            studentAfternoonBusMap={studentAfternoonBusMap}
            onAttendanceChange={handleAttendanceChange}
            onCycleAttendanceStatus={cycleAttendanceStatus}
            onEditStudent={handleStartEditStudent}
            onBusUnassignRequest={setBusUnassignTarget}
            classKey={selectedClassKey}
            userEmail={user?.email || undefined}
          />
        </TabsContent>
        {/* 탭 3: 학급 관리 (칠판 알림장, 숙제 체크/프레젠테이션, 행동 관찰, 상담 일지, 월별 매트릭스, 학년 자료 공유) */}
        <TabsContent value="class-management" className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0 space-y-3 p-0.5">
          {/* 학급 선택 바 (전교 권한일 경우 다른 학급도 선택/조회 가능) */}
          {availableClassKeys.length > 1 && (
            <div className="flex items-center justify-between gap-2 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-[10px] sm:text-xs shrink-0">
                  {t('p.teacher.homeroom.65')}
                </Badge>
                <span className="hidden sm:inline text-xs text-slate-500">{t('p.teacher.homeroom.72')}</span>
              </div>
              <div className="w-36 sm:w-48 shrink-0">
                <Select value={selectedClassKey} onValueChange={(val) => { setSelectedClassKey(val); setSelectedStudentId(''); }}>
                  <SelectTrigger className="h-8 text-xs font-semibold bg-white">
                    <SelectValue placeholder={t('p.teacher.homeroom.65')} />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {availableClassKeys.map(key => (
                      <SelectItem key={key} value={key} className="text-xs font-medium">
                        {formatClassLabel(key)} {myHomeroomKeys.includes(key) ? t('p.teacher.homeroom.66') : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <ClassManagementTab
            classKey={classDataKey}
            classLabel={selectedClassKey ? formatClassLabel(selectedClassKey) : t('p.teacher.homeroom.73')}
            students={classStudents}
            userEmail={user?.email || undefined}
          />
        </TabsContent>

        {/* 탭 4: 학년 자료 공유 (Google Drive 05_학년별 수업자료 공유 폴더) */}
        <TabsContent value="grade-materials" className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0 space-y-3 p-0.5">
          <GradeMaterialsTab
            classKey={selectedClassKey}
            classLabel={selectedClassKey ? formatClassLabel(selectedClassKey) : t('p.teacher.homeroom.73')}
            userEmail={user?.email || undefined}
          />
        </TabsContent>

        {/* 탭 5: 학부모 소통 (알림장, 메신저, 학부모 상담) */}
        <TabsContent value="consultation" className="data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden m-0 space-y-3 p-0.5">
          {/* 학급 선택 바 (전교 권한일 경우 다른 학급도 선택/조회 가능) */}
          {availableClassKeys.length > 1 && (
            <div className="flex items-center justify-between gap-2 bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-bold text-[10px] sm:text-xs shrink-0">
                  {t('p.teacher.homeroom.65')}
                </Badge>
                <span className="hidden sm:inline text-xs text-slate-500">{t('p.teacher.homeroom.74')}</span>
              </div>
              <div className="w-36 sm:w-48 shrink-0">
                <Select value={selectedClassKey} onValueChange={(val) => { setSelectedClassKey(val); setSelectedStudentId(''); }}>
                  <SelectTrigger className="h-8 text-xs font-semibold bg-white">
                    <SelectValue placeholder={t('p.teacher.homeroom.65')} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableClassKeys.map(key => (
                      <SelectItem key={key} value={key} className="text-xs font-medium">
                        {formatClassLabel(key)} {myHomeroomKeys.includes(key) ? t('p.teacher.homeroom.66') : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <ParentCommunicationTab
            classKey={classDataKey}
            classLabel={selectedClassKey ? formatClassLabel(selectedClassKey) : t('p.teacher.homeroom.73')}
            students={classStudents}
            userEmail={user?.email || undefined}
            initialRole="TEACHER"
          />
        </TabsContent>
      </Tabs>

      {/* 사진 일괄 등록 모달 */}
      <BatchPhotoModal 
        isOpen={isBatchPhotoOpen}
        onClose={() => setIsBatchPhotoOpen(false)}
        students={allStudents}
      />

      {/* 개별 학생 정보 및 사진 수정 모달 */}
      <EditHomeroomStudentDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        editStudentForm={editStudentForm}
        setEditStudentForm={setEditStudentForm}
        editPhotoInputRef={editPhotoInputRef}
        onPhotoChange={handleEditPhotoChange}
        onSave={handleSaveEditStudent}
      />

      <BusUnassignConfirmDialog
        target={busUnassignTarget}
        onClose={() => setBusUnassignTarget(null)}
      />
    </div>
  </MainLayout>
);
}
