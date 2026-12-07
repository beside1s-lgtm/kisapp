'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { buildStaffApiHeaders } from '@/lib/staffApiHeaders';
import { useAuth } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import type { TargetGroupType } from '@/lib/types';
import { createDepartmentTask, sendDepartmentTaskEmailNotifications } from '@/lib/services/departmentTaskService';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ClipboardList,
  Users,
  Building2,
  GraduationCap,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
  Calendar,
  Trophy,
  Check,
  FileText,
  FileSpreadsheet,
  Sparkles,
  ExternalLink,
  Table,
  HelpCircle,
  Layers,
  Paperclip,
  FileUp,
  X,
  Image as ImageIcon,
  HardDrive,
  Presentation,
  Repeat,
  BellRing,
  Briefcase,
  Folder,
  Mail
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { TaskAttachment, RoutineScheduleConfig, GoogleDriveConfig } from '@/lib/types';
import { calculateCurrentRoutineCycle, formatDateToYYYYMMDD } from '@/lib/routineTaskUtils';
import { GoogleDrivePickerModal } from './google-drive-picker-modal';
import { getDriveTypeInfo } from '@/lib/services/googleDriveService';
import { getGoogleDriveConfig, getOrgStructure } from '@/lib/services/settingsService';
import {
  listDriveFilingFolderOptions,
  resolveDefaultFilingFolderOption,
  resolveDriveFoldersForDuties,
  inferHandoverCategoryFromTarget,
  type DriveFilingFolderOption,
} from '@/lib/drive/deptFolderMapping';
import {
  resolveTeacherFilingDutiesList,
  CURRENT_SCHOOL_YEAR,
} from '@/lib/services/handoverService';
import { DriveFilingHandoverCard } from '@/components/document-form/DriveFilingHandoverCard';
import { 
  onSystemTaskTemplatesUpdate, 
  saveSystemTaskTemplate, 
  SystemTaskTemplate, 
  BUILTIN_TASK_TEMPLATES 
} from '@/lib/services/taskTemplateService';
import { EventDetailsSection } from './EventDetailsSection';
import { TaskTypeConfigSection } from './TaskTypeConfigSection';

interface CreateDepartmentTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgData?: any;
  allTeachers?: Array<{ email: string; name: string; dept?: string }>;
}

const ALL_GRADES = ['1학년', '2학년', '3학년', '4학년', '5학년', '6학년'];

const EVENT_TYPE_OPTIONS = [
  { value: 'sports_day', label: '스포츠 데이 (운동회 / 체육대회)' },
  { value: 'arts_festival', label: '학예발표회 (축제 / 전시회)' },
  { value: 'field_trip', label: '현장체험학습 (수련활동 / 수학여행)' },
  { value: 'career_volunteer', label: '진로체험 및 학생 봉사활동' },
  { value: 'competition', label: '교내 대회 및 특별 활동' },
  { value: 'general_event', label: '기타 교내외 주요 행사' },
];

const LOCATION_QUICK_TAGS = [
  '대운동장',
  '메인 체육관',
  '소체육관',
  '강당',
  '시청각실',
  '각 학급 교실',
  '풋살장',
  '도서관',
];

export const PRESET_SHEET_TEMPLATES = [
  {
    id: 'sports_scenario',
    name: '[체육/행사] 학년별 세부 운영 시나리오 및 타임테이블 양식',
    desc: '학년별 경기 종목, 세부 규칙, 시간대, 장소 및 안전 유의사항 취합',
    columns: ['학년/반', '프로그램명', '시간대', '진행장소', '담당교사', '준비물', '안전지도대책']
  },
  {
    id: 'budget_supply',
    name: '[예산/물품] 부서 및 학년 소요 교구/기자재 신청 양식',
    desc: '학년/부서별 필요 교구, 수량, 단가, 규격, 소요 예산 취합',
    columns: ['신청부서/학년', '품명/규격', '수량', '예상단가(VND)', '총금액(VND)', '활용목적/비고']
  },
  {
    id: 'afterschool_roster',
    name: '[방과후/동아리] 학생 활동 명단 및 강사 출결 취합 양식',
    desc: '강좌별/부서별 학생 명단, 강의실, 강사 출결 현황 실시간 집계',
    columns: ['강좌명/동아리', '담당교사/강사', '활동장소', '참여학생수', '주요활동내용', '출결특이사항']
  },
  {
    id: 'facility_inspection',
    name: '[시설/환경] 교실 환경구성 및 안전 점검 체크리스트 양식',
    desc: '각 학급 및 특별실 시설 점검 상태, 보수 요청 사항 취합',
    columns: ['점검구역/학급', '점검일자', '시설상태(양호/요보수)', '보수요청내용', '점검자', '조치기한']
  }
];

export interface DraftColumnDef {
  id: string;
  name: string;   // 컬럼명 (예: "프로그램명")
  guide: string;  // 작성 안내 / 입력 예시 (예: "예: 볼풀공 던지기 / 줄다리기")
}

export const COLUMN_PRESETS: { id: string; title: string; columns: DraftColumnDef[] }[] = [
  {
    id: 'sports_event',
    title: '행사 / 타임테이블',
    columns: [
      { id: '1', name: '구분(학년)', guide: '예: 1학년 전체 또는 1반' },
      { id: '2', name: '프로그램명', guide: '예: 볼풀공 던지기, 릴레이' },
      { id: '3', name: '시간대', guide: '예: 09:00 ~ 09:40' },
      { id: '4', name: '진행 장소', guide: '예: 메인 체육관, 대운동장' },
      { id: '5', name: '담당교사', guide: '예: 담임교사 및 체육담당' },
      { id: '6', name: '준비물/교구', guide: '예: 바구니 4개, 호루라기' },
      { id: '7', name: '안전 및 유의사항', guide: '예: 준비운동 철저, 보건교사 대기' },
    ]
  },
  {
    id: 'budget_order',
    title: '예산 / 교구 신청',
    columns: [
      { id: '1', name: '신청 학년/부서', guide: '예: 3학년부 / 예체능과' },
      { id: '2', name: '품명 및 규격', guide: '예: 배구공 (소프트 4호)' },
      { id: '3', name: '수량', guide: '예: 10개' },
      { id: '4', name: '예상 단가(VND)', guide: '예: 150,000' },
      { id: '5', name: '총 금액(VND)', guide: '예: 1,500,000' },
      { id: '6', name: '활용 목적 및 비고', guide: '예: 2학기 배구 단원 수업용' },
    ]
  },
  {
    id: 'roster_activity',
    title: '명단 / 활동 취합',
    columns: [
      { id: '1', name: '소속 / 학급', guide: '예: 5학년 2반' },
      { id: '2', name: '학생/교사 성명', guide: '예: 홍길동' },
      { id: '3', name: '담당 역할', guide: '예: 진행 보조, 계측' },
      { id: '4', name: '활동 장소', guide: '예: 컴퓨터실 2관' },
      { id: '5', name: '제출/확인 일자', guide: '예: 2026-09-10' },
      { id: '6', name: '비고 / 특이사항', guide: '예: 알레르기 유무 등' },
    ]
  },
  {
    id: 'facility_inspection',
    title: '시설 / 안전 점검',
    columns: [
      { id: '1', name: '점검 구역/교실', guide: '예: 1학년 1반 교실' },
      { id: '2', name: '점검 일시', guide: '예: 2026-09-02' },
      { id: '3', name: '점검 상태', guide: '예: 양호 / 요보수' },
      { id: '4', name: '보수 요청 내용', guide: '예: 에어컨 필터 세척 필요' },
      { id: '5', name: '점검 교사', guide: '예: 김선생' },
    ]
  }
];

export type ExtendedTaskType = 
  | 'file_submission' 
  | 'acknowledgment' 
  | 'sheets_custom' 
  | 'sheets_template' 
  | 'html_draft';

export interface ScheduleItem {
  id: string;
  time: string;
  program: string;
  location: string;
  manager: string;
}

export interface BudgetItem {
  id: string;
  item: string;
  amount: number;
  note: string;
}

export function CreateDepartmentTaskDialog({
  open,
  onOpenChange,
  orgData,
  allTeachers = []
}: CreateDepartmentTaskDialogProps) {
  const { profile } = useAuth();
  const { toast } = useToast();

  // 업무 대분류: 일반 업무 vs 행사/프로젝트 계획 vs 루틴 업무 요청
  const [taskCategory, setTaskCategory] = useState<'general' | 'event' | 'routine'>('general');

  // 루틴(반복) 업무 설정 상태
  const [routineCycle, setRoutineCycle] = useState<'weekly' | 'monthly'>('weekly');
  const [routineDayOfWeek, setRoutineDayOfWeek] = useState<number>(1); // 1: 월요일
  const [routineDayOfMonth, setRoutineDayOfMonth] = useState<number>(1); // 매월 1일
  const [routineAlarmTime, setRoutineAlarmTime] = useState<string>('08:30');
  const [routineDurationDays, setRoutineDurationDays] = useState<number>(5);

  // 공통 기본 정보
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetType, setTargetType] = useState<TargetGroupType>('dept');
  
  // 복수 선택 지원: 부서 및 학년
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [selectedGrades, setSelectedGrades] = useState<string[]>(['1학년']);
  const [selectedCustomEmails, setSelectedCustomEmails] = useState<string[]>([]);
  
  // 확장된 업무 해결 방식 (사용자 지정 시트 / 프리셋 템플릿 / 기안문 직행 표)
  const [taskType, setTaskType] = useState<ExtendedTaskType>('file_submission');
  
  // 구글 시트 / 협업 서식 전용 상태
  const [customSheetUrl, setCustomSheetUrl] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('sports_scenario');
  
  // 표준 템플릿 DB 실시간 동기화 상태
  const [systemTemplates, setSystemTemplates] = useState<SystemTaskTemplate[]>(BUILTIN_TASK_TEMPLATES);

  // 세부 옵션 B(표준 템플릿)에서 선택한 프리셋의 컬럼을 직접 수정/추가/삭제할 수 있는 상태
  const [templateColumns, setTemplateColumns] = useState<DraftColumnDef[]>(() => {
    const t = BUILTIN_TASK_TEMPLATES[0];
    return t.columns.map((colName, idx) => ({ id: `${Date.now()}_${idx}`, name: colName, guide: '' }));
  });

  // DB 템플릿 실시간 구독
  useEffect(() => {
    const unsub = onSystemTaskTemplatesUpdate((list) => {
      setSystemTemplates(list);
    });
    return () => unsub();
  }, []);

  // 템플릿 선택이 바뀔 때 해당 템플릿의 컬럼들로 자동 로드
  useEffect(() => {
    const tpl = systemTemplates.find(t => t.id === selectedTemplateId);
    if (tpl) {
      if (tpl.columnDefs && tpl.columnDefs.length > 0) {
        setTemplateColumns(tpl.columnDefs.map((c, i) => ({ id: `${Date.now()}_${i}`, name: c.name, guide: c.guide || '' })));
      } else {
        setTemplateColumns(tpl.columns.map((colName, i) => ({
          id: `${Date.now()}_${i}`,
          name: colName,
          guide: ''
        })));
      }
    }
  }, [selectedTemplateId, systemTemplates]);

  // 세부 옵션 B 템플릿 컬럼 조작 함수들 (컬럼명 변경, 추가, 삭제, 순서이동)
  const handleTemplateAddColumn = () => {
    setTemplateColumns(prev => [
      ...prev,
      { id: `${Date.now()}_${Math.random()}`, name: '', guide: '' }
    ]);
  };

  const handleTemplateUpdateColumn = (id: string, name: string) => {
    setTemplateColumns(prev => prev.map(c => c.id === id ? { ...c, name } : c));
  };

  const handleTemplateRemoveColumn = (id: string) => {
    if (templateColumns.length <= 1) {
      toast({ title: '삭제 불가', description: '템플릿에는 최소 1개 이상의 컬럼이 필요합니다.', variant: 'destructive' });
      return;
    }
    setTemplateColumns(prev => prev.filter(c => c.id !== id));
  };

  const handleTemplateMoveColumn = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= templateColumns.length) return;
    setTemplateColumns(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleTemplateClearColumns = () => {
    setTemplateColumns([{ id: `${Date.now()}_1`, name: '', guide: '' }]);
    toast({ title: '내용 비우기 완료', description: '템플릿 컬럼이 초기화되었습니다. 원하는 컬럼을 입력해주세요.' });
  };

  const handleTemplateResetToOriginal = () => {
    const tpl = systemTemplates.find(t => t.id === selectedTemplateId);
    if (tpl) {
      setTemplateColumns(tpl.columns.map((colName, i) => ({
        id: `${Date.now()}_${i}`,
        name: colName,
        guide: ''
      })));
      toast({ title: '초기화 완료', description: '원래 템플릿의 기본 컬럼으로 복원되었습니다.' });
    }
  };

  // 관리자 기능: 현재 수정한 템플릿 구성을 학교 표준 템플릿(DB)으로 영구 저장
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const handleSaveCurrentAsSchoolTemplate = async () => {
    const currentTpl = systemTemplates.find(t => t.id === selectedTemplateId);
    const validColNames = templateColumns.map(c => c.name.trim()).filter(Boolean);
    if (validColNames.length === 0) {
      toast({ title: '저장 불가', description: '최소 1개 이상의 유효한 컬럼명이 필요합니다.', variant: 'destructive' });
      return;
    }

    setIsSavingTemplate(true);
    try {
      await saveSystemTaskTemplate({
        id: selectedTemplateId,
        name: currentTpl?.name || '[학교 표준] 맞춤형 업무 양식',
        desc: currentTpl?.desc || '학교 맞춤형으로 수정된 표준 양식',
        columns: validColNames,
        columnDefs: templateColumns.filter(c => c.name.trim()),
        updatedBy: profile?.name || '관리자'
      });
      toast({
        title: '학교 표준 템플릿 저장 완료',
        description: '수정한 컬럼 구성이 학교 표준 양식으로 영구 저장되어 전 교원에게 반영됩니다.'
      });
    } catch (err: any) {
      toast({
        title: '저장 실패',
        description: err.message || '템플릿 저장 중 오류가 발생했습니다.',
        variant: 'destructive'
      });
    } finally {
      setIsSavingTemplate(false);
    }
  };
  
  // 기안문 직행 HTML 표 전용 스마트 컬럼 빌더 상태 (개별 입력칸 지원)
  const [draftColumns, setDraftColumns] = useState<DraftColumnDef[]>(COLUMN_PRESETS[0].columns);

  const handleAddColumn = () => {
    setDraftColumns(prev => [
      ...prev,
      { id: `${Date.now()}_${Math.random()}`, name: '', guide: '' }
    ]);
  };

  const handleUpdateColumn = (id: string, field: 'name' | 'guide', val: string) => {
    setDraftColumns(prev => prev.map(c => c.id === id ? { ...c, [field]: val } : c));
  };

  const handleRemoveColumn = (id: string) => {
    if (draftColumns.length <= 1) {
      toast({ title: '삭제 불가', description: '표에는 최소 1개 이상의 컬럼이 필요합니다.', variant: 'destructive' });
      return;
    }
    setDraftColumns(prev => prev.filter(c => c.id !== id));
  };

  const handleMoveColumn = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= draftColumns.length) return;
    setDraftColumns(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleApplyPreset = (presetId: string) => {
    const p = COLUMN_PRESETS.find(x => x.id === presetId);
    if (p) {
      setDraftColumns(p.columns.map((c, i) => ({ ...c, id: `${Date.now()}_${i}` })));
      toast({ title: '템플릿 적용 완료', description: `[${p.title}] 템플릿 컬럼 구성이 적용되었습니다.` });
    }
  };

  const handleClearColumns = () => {
    setDraftColumns([{ id: `${Date.now()}_1`, name: '', guide: '' }]);
    toast({ title: '내용 비우기 완료', description: '표 항목이 초기화되었습니다. 원하는 컬럼을 입력해주세요.' });
  };

  // 업무 참고자료 (공문, 운영계획서 PDF, 안내 이미지 등)
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const handleSelectDriveAttachment = (item: TaskAttachment) => {
    setAttachments(prev => [...prev, item]);
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    setIsUploadingAttachment(true);

    try {
      const storage = getStorage();
      const uploadedList: TaskAttachment[] = [];

      for (const file of files) {
        if (file.size > 50 * 1024 * 1024) {
          toast({
            variant: 'destructive',
            title: '용량 초과',
            description: `${file.name} 파일이 너무 큽니다 (최대 50MB).`,
          });
          continue;
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileRef = ref(storage, `task_materials/${Date.now()}_${safeName}`);
        await uploadBytes(fileRef, file);
        const downloadUrl = await getDownloadURL(fileRef);

        uploadedList.push({
          name: file.name,
          url: downloadUrl,
          size: file.size,
          type: file.type || 'application/octet-stream',
        });
      }

      if (uploadedList.length > 0) {
        setAttachments(prev => [...prev, ...uploadedList]);
        toast({
          title: '참고자료 첨부 완료',
          description: `${uploadedList.length}건의 파일이 등록되었습니다.`
        });
      }
    } catch (err: any) {
      console.error('Task attachment upload error:', err);
      toast({
        variant: 'destructive',
        title: '업로드 실패',
        description: err.message || '참고자료 업로드 중 오류가 발생했습니다.'
      });
    } finally {
      setIsUploadingAttachment(false);
      if (attachmentInputRef.current) {
        attachmentInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const [deadline, setDeadline] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customSearchQuery, setCustomSearchQuery] = useState('');

  // 생성 문서 저장 폴더(Google Drive) & 학년 말 인수인계 타임라인 자동 추가 옵션 (기본 체크)
  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig | null>(null);
  const [resolvedOrgData, setResolvedOrgData] = useState<any>(orgData || null);
  const [selectedFilingValue, setSelectedFilingValue] = useState<string>('');
  const [addToHandover, setAddToHandover] = useState<boolean>(true);
  // 수신 교사 이메일 알림 발송 여부 (선택)
  const [notifyByEmail, setNotifyByEmail] = useState<boolean>(false);
  const userEditedFilingRef = useRef<boolean>(false);

  // ── 행사/프로젝트 전용 상태 ──
  const [eventType, setEventType] = useState<string>('sports_day');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [location, setLocation] = useState('학교 대운동장 및 메인 체육관');
  const [purpose, setPurpose] = useState('전교생이 함께 참여하는 활동을 통해 창의적 역량을 함양하고 소통과 배려를 실천함.');
  
  // 시간대별 일정표
  const [schedules, setSchedules] = useState<ScheduleItem[]>([
    { id: '1', time: '08:30 ~ 09:00', program: '개회식 및 준비활동', location: '대운동장', manager: '진행위원, 체육담당' },
    { id: '2', time: '09:00 ~ 11:30', program: '오전 메인 프로그램 및 학년별 활동', location: '대운동장/체육관', manager: '각 학년 담임교사' },
    { id: '3', time: '13:00 ~ 15:00', program: '오후 종합 활동 및 폐회식', location: '메인 체육관', manager: '전 교직원' },
  ]);

  // 소요 예산 내역
  const [budgets, setBudgets] = useState<BudgetItem[]>([
    { id: '1', item: '기념품 및 시상품 구입비', amount: 3000000, note: '참가 학생 전원' },
    { id: '2', item: '행사 운영 물품 및 현수막 제작', amount: 1500000, note: '현수막, 진행 소품' },
    { id: '3', item: '학생 음료 및 다과비', amount: 1200000, note: '생수 및 간식' },
  ]);

  // 총 예산 계산
  const totalBudget = useMemo(() => {
    return budgets.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
  }, [budgets]);

  // 1. 순수 교직원 목록만 필터링 (학생/학부모 원천 배제)
  const facultyOnlyList = useMemo(() => {
    return (allTeachers || []).filter(t => {
      const deptLower = (t.dept || '').toLowerCase();
      const nameLower = (t.name || '').toLowerCase();
      const isStudent = deptLower.includes('student') || deptLower.includes('학생') || nameLower.includes('student') || nameLower.includes('학생');
      const isParent = deptLower.includes('parent') || deptLower.includes('학부모') || nameLower.includes('parent') || nameLower.includes('학부모');
      return !isStudent && !isParent && !!t.email && !!t.name;
    });
  }, [allTeachers]);

  // User's department list from orgData
  const myDepartments = useMemo(() => {
    if (!orgData?.departments || !profile?.email) return [];
    const emailLower = profile.email.toLowerCase();
    return orgData.departments.filter((d: any) => 
      d.headEmail?.toLowerCase() === emailLower || 
      d.memberEmails?.some((m: string) => m?.toLowerCase() === emailLower)
    );
  }, [orgData, profile]);

  // Available departments in school
  const allDepartments: string[] = useMemo(() => {
    return (orgData?.departments || []).map((d: any) => d.name);
  }, [orgData]);

  // Set default selected dept & load Drive/Org config when dialog opens
  useEffect(() => {
    if (open) {
      setAddToHandover(true);
      userEditedFilingRef.current = false;

      if (myDepartments.length > 0) {
        setSelectedDepts([myDepartments[0].name]);
      } else if (allDepartments.length > 0) {
        setSelectedDepts([allDepartments[0]]);
      }

      getGoogleDriveConfig()
        .then(cfg => {
          if (cfg) setDriveConfig(cfg);
        })
        .catch(() => {});

      if (orgData) {
        setResolvedOrgData(orgData);
      } else {
        getOrgStructure()
          .then(org => {
            if (org) setResolvedOrgData(org);
          })
          .catch(() => {});
      }
    }
  }, [open, orgData]);

  const effectiveOrg = resolvedOrgData || orgData;
  const creatorDeptName = useMemo(() => {
    if (myDepartments.length > 0 && myDepartments[0]?.name) return myDepartments[0].name;
    return profile?.dept || '';
  }, [myDepartments, profile?.dept]);

  const myAssignedFilingDuties = useMemo(() => {
    if (!profile?.email || !effectiveOrg) return [];
    return resolveTeacherFilingDutiesList(profile.email, effectiveOrg, creatorDeptName);
  }, [profile?.email, effectiveOrg, creatorDeptName]);

  const myMatchedDriveFolders = useMemo(() => {
    if (!driveConfig || myAssignedFilingDuties.length === 0) return [];
    return resolveDriveFoldersForDuties(
      myAssignedFilingDuties,
      driveConfig,
      CURRENT_SCHOOL_YEAR,
      creatorDeptName,
      effectiveOrg
    );
  }, [myAssignedFilingDuties, driveConfig, creatorDeptName, effectiveOrg]);

  const filingOptions = useMemo(
    () => listDriveFilingFolderOptions(driveConfig, effectiveOrg, CURRENT_SCHOOL_YEAR, myMatchedDriveFolders),
    [driveConfig, effectiveOrg, myMatchedDriveFolders]
  );

  const selectedFilingOption = useMemo(
    () => filingOptions.find(o => o.value === selectedFilingValue) || null,
    [filingOptions, selectedFilingValue]
  );

  useEffect(() => {
    if (!open || userEditedFilingRef.current) return;
    if (filingOptions.length === 0) return;

    const defaultOpt = resolveDefaultFilingFolderOption(filingOptions, {
      myMatchedFolders: myMatchedDriveFolders,
      teacherDeptName: creatorDeptName,
    });
    if (defaultOpt) {
      setSelectedFilingValue(defaultOpt.value);
    }
  }, [open, filingOptions, myMatchedDriveFolders, creatorDeptName]);

  // 행사 및 루틴 템플릿 전환 시 기본값 설정
  useEffect(() => {
    if (taskCategory === 'event') {
      if (!title || title.includes('방과후 지도계획서') || title.includes('점검표') || title.includes('현황')) {
        const year = new Date().getFullYear();
        setTitle(`${year}학년도 초등 스포츠 데이(체육대회) 한마당 운영 계획`);
      }
      if (targetType === 'dept' || targetType === 'head') {
        setTargetType('grade');
        setSelectedGrades(['1학년', '2학년', '3학년', '4학년', '5학년', '6학년']);
      }
      // 행사 계획일 때는 기본적으로 [기안문 직행 HTML 표] 또는 [시트 템플릿] 권장
      if (taskType === 'file_submission') {
        setTaskType('html_draft');
      }
    } else if (taskCategory === 'routine') {
      if (!title || title.includes('스포츠 데이')) {
        setTitle('교실 안전 및 소방시설 정기점검표 작성');
      }
    }
  }, [taskCategory]);

  // 부서 토글
  const toggleDept = (dept: string) => {
    setSelectedDepts(prev => 
      prev.includes(dept) ? prev.filter(d => d !== dept) : [...prev, dept]
    );
  };

  const selectAllDepts = () => {
    setSelectedDepts([...allDepartments]);
  };

  const clearAllDepts = () => {
    setSelectedDepts([]);
  };

  // 학년 토글
  const toggleGrade = (grade: string) => {
    setSelectedGrades(prev => 
      prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade]
    );
  };

  const setGradePreset = (preset: 'low' | 'mid' | 'high' | 'all' | 'none') => {
    if (preset === 'low') setSelectedGrades(['1학년', '2학년']);
    else if (preset === 'mid') setSelectedGrades(['3학년', '4학년']);
    else if (preset === 'high') setSelectedGrades(['5학년', '6학년']);
    else if (preset === 'all') setSelectedGrades(['1학년', '2학년', '3학년', '4학년', '5학년', '6학년']);
    else if (preset === 'none') setSelectedGrades([]);
  };

  // 일정 항목 추가/삭제
  const addScheduleItem = () => {
    setSchedules(prev => [
      ...prev,
      { id: Date.now().toString(), time: '10:00 ~ 11:00', program: '신규 프로그램', location: '대운동장', manager: '담당교사' }
    ]);
  };

  const removeScheduleItem = (id: string) => {
    setSchedules(prev => prev.filter(s => s.id !== id));
  };

  const updateScheduleItem = (id: string, field: keyof ScheduleItem, value: string) => {
    setSchedules(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
  };

  // 예산 항목 추가/삭제
  const addBudgetItem = () => {
    setBudgets(prev => [
      ...prev,
      { id: Date.now().toString(), item: '신규 예산 항목', amount: 500000, note: '산출 내역' }
    ]);
  };

  const removeBudgetItem = (id: string) => {
    setBudgets(prev => prev.filter(b => b.id !== id));
  };

  const updateBudgetItem = (id: string, field: keyof BudgetItem, value: any) => {
    setBudgets(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  // Calculate target recipients
  const targetRecipients = useMemo(() => {
    const emailToNameMap: { [email: string]: string } = {};
    facultyOnlyList.forEach(t => {
      if (t.email) emailToNameMap[t.email.toLowerCase()] = t.name;
    });

    if (targetType === 'all') {
      const list = facultyOnlyList.map(t => t.email.toLowerCase());
      return { emails: Array.from(new Set(list)), names: emailToNameMap };
    }

    if (targetType === 'dept' && selectedDepts.length > 0 && orgData?.departments) {
      const emails = new Set<string>();
      selectedDepts.forEach(deptName => {
        const deptObj = orgData.departments.find((d: any) => d.name === deptName);
        if (deptObj) {
          if (deptObj.headEmail) emails.add(deptObj.headEmail.toLowerCase());
          (deptObj.memberEmails || []).forEach((m: string) => {
            if (m) emails.add(m.toLowerCase());
          });
        }
      });
      return { emails: Array.from(emails), names: emailToNameMap };
    }

    if (targetType === 'grade' && selectedGrades.length > 0 && orgData?.homerooms) {
      const emails = new Set<string>();
      selectedGrades.forEach(gradeName => {
        const gradeNum = gradeName.replace('학년', '');
        Object.entries(orgData.homerooms).forEach(([gc, email]) => {
          if (gc.startsWith(gradeNum) && email) {
            emails.add((email as string).toLowerCase());
          }
        });
        if (orgData.gradeHeads?.[gradeName]) {
          emails.add(orgData.gradeHeads[gradeName].toLowerCase());
        }
      });
      return { emails: Array.from(emails), names: emailToNameMap };
    }

    if (targetType === 'head') {
      const emails = new Set<string>();
      // 1. 행정 부서 부장
      (orgData?.departments || []).forEach((d: any) => {
        if (d.headEmail) emails.add(d.headEmail.toLowerCase());
      });
      // 2. 학년 부장
      if (orgData?.gradeHeads) {
        Object.values(orgData.gradeHeads).forEach(headEmail => {
          if (headEmail && headEmail !== 'unassigned') {
            emails.add((headEmail as string).toLowerCase());
          }
        });
      }
      // 3. 교무부장
      if (orgData?.academicHead) {
        emails.add(orgData.academicHead.toLowerCase());
      }
      return { emails: Array.from(emails), names: emailToNameMap };
    }

    if (targetType === 'custom') {
      return { emails: selectedCustomEmails.map(e => e.toLowerCase()), names: emailToNameMap };
    }

    return { emails: [], names: emailToNameMap };
  }, [targetType, selectedDepts, selectedGrades, selectedCustomEmails, facultyOnlyList, orgData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ variant: 'destructive', title: '입력 오류', description: '업무(행사) 제목을 입력해주세요.' });
      return;
    }
    if (targetRecipients.emails.length === 0) {
      toast({ variant: 'destructive', title: '대상 오류', description: '업무를 할당할 대상 교직원이 1명 이상이어야 합니다.' });
      return;
    }

    if (taskType === 'sheets_custom' && !customSheetUrl.trim()) {
      toast({ variant: 'destructive', title: '입력 오류', description: '연결할 Google Sheets 공유 링크(URL)를 입력해주세요.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const targetDeptSummary = targetType === 'dept' ? selectedDepts.join(', ') : undefined;
      const targetGradeSummary = targetType === 'grade' ? selectedGrades.join(', ') : undefined;

      const eventPayload = taskCategory === 'event' ? {
        eventType,
        startDate,
        endDate,
        location,
        targetGrades: selectedGrades,
        purpose,
        schedules,
        budgets,
        totalBudget
      } : undefined;

      const activeTemplate = systemTemplates.find(t => t.id === selectedTemplateId) || PRESET_SHEET_TEMPLATES.find(t => t.id === selectedTemplateId);
      const parsedDraftColumns = draftColumns.map(c => c.name.trim()).filter(Boolean);
      const parsedTemplateColumns = templateColumns.map(c => c.name.trim()).filter(Boolean);

      if (taskType === 'html_draft' && parsedDraftColumns.length === 0) {
        toast({ variant: 'destructive', title: '입력 오류', description: '표 컬럼 항목을 최소 1개 이상 입력해주세요.' });
        setIsSubmitting(false);
        return;
      }
      if (taskType === 'sheets_template' && parsedTemplateColumns.length === 0) {
        toast({ variant: 'destructive', title: '입력 오류', description: '템플릿 컬럼 항목을 최소 1개 이상 입력해주세요.' });
        setIsSubmitting(false);
        return;
      }

      let autoGeneratedSheetUrl: string | undefined = undefined;
      let resolvedFolderIdFromApi: string | undefined = undefined;
      let resolvedFolderUrlFromApi: string | undefined = undefined;
      let finalAttachments = [...attachments];

      const activeFilingOpt =
        filingOptions.find(o => o.value === selectedFilingValue) || selectedFilingOption;

      // Google Drive 연동 활성화 상태 시 Google Spreadsheet 자동 생성 (파일명: 업무 제목, 저장 폴더: 사용자 선택 담당 폴더)
      if (taskType === 'sheets_template') {
        try {
          const driveCfg = driveConfig || (await getGoogleDriveConfig());
          if (driveCfg && driveCfg.enabled && driveCfg.rootFolderId) {
            const now = new Date();
            const curAcadYear = String(now.getMonth() + 1 >= 3 ? now.getFullYear() : now.getFullYear() - 1);
            const fallbackFolderId =
              driveCfg.yearlyFolders?.[curAcadYear]?.taskWorkId ||
              driveCfg.subFolders?.taskWorkId ||
              driveCfg.rootFolderId;
            const targetFolderId = activeFilingOpt?.folderId || (activeFilingOpt?.isVirtual ? '' : fallbackFolderId);
            const createRes = await fetch('/api/drive/create-sheet', {
              method: 'POST',
              headers: await buildStaffApiHeaders(),
              body: JSON.stringify({
                title: title.trim(),
                parentFolderId: targetFolderId || undefined,
                academicYear: curAcadYear,
                deptName: activeFilingOpt?.deptName,
                folderName: activeFilingOpt?.folderName,
                rootFolderId: driveCfg.rootFolderId,
                columns: parsedTemplateColumns,
                columnDefs: templateColumns.filter(c => c.name.trim())
              })
            });
            const createData = await createRes.json();
            if (createData.folderId) resolvedFolderIdFromApi = createData.folderId;
            if (createData.folderUrl) resolvedFolderUrlFromApi = createData.folderUrl;
            if (createData.success && createData.sheetUrl) {
              autoGeneratedSheetUrl = createData.sheetUrl;
              // 참고자료 목록에도 자동 생성된 구글 시트 추가
              finalAttachments.push({
                name: `${title.trim()} [Google 시트]`,
                url: createData.sheetUrl,
                size: 0,
                type: 'application/vnd.google-apps.sheet',
                isGoogleDrive: true,
                driveFileType: 'sheet',
                driveFileId: createData.fileId
              });
            } else {
              console.warn('[CreateTask] Google Sheet 자동 생성 안내:', createData.error);
            }
          }
        } catch (driveErr) {
          console.warn('[CreateTask] Google Drive 연동 중 예외 발생, 시스템 내부 양식으로 대체:', driveErr);
        }
      }

      const sheetsConfig = (taskType === 'sheets_custom' || taskType === 'sheets_template' || taskType === 'html_draft') ? {
        mode: taskType === 'sheets_custom' ? 'custom' as const : taskType === 'sheets_template' ? 'template' as const : 'html_draft' as const,
        sheetUrl: taskType === 'sheets_custom' ? customSheetUrl.trim() : (autoGeneratedSheetUrl || undefined),
        templateId: taskType === 'sheets_template' ? selectedTemplateId : undefined,
        templateName: taskType === 'sheets_template' ? activeTemplate?.name : undefined,
        columns: taskType === 'html_draft' ? parsedDraftColumns : (taskType === 'sheets_template' ? parsedTemplateColumns : undefined),
        columnDefs: taskType === 'html_draft' 
          ? draftColumns.filter(c => c.name.trim()) 
          : (taskType === 'sheets_template' ? templateColumns.filter(c => c.name.trim()) : undefined),
        autoDraftTable: taskType === 'html_draft'
      } : undefined;

      const routinePayload: RoutineScheduleConfig | undefined = taskCategory === 'routine' ? {
        cycle: routineCycle,
        dayOfWeek: routineCycle === 'weekly' ? routineDayOfWeek : undefined,
        dayOfMonth: routineCycle === 'monthly' ? routineDayOfMonth : undefined,
        time: routineAlarmTime,
        durationDays: routineDurationDays,
        alarmText: routineCycle === 'weekly' 
          ? `매주 ${['일', '월', '화', '수', '목', '금', '토'][routineDayOfWeek]}요일 정기 제출` 
          : `매월 ${routineDayOfMonth}일 정기 점검/제출`
      } : undefined;

      // 루틴 업무의 경우 이번 주/이번 달 마감일을 자동 산출
      let finalDeadline = deadline;
      if (taskCategory === 'routine' && routinePayload) {
        const cycleInfo = calculateCurrentRoutineCycle(routinePayload, new Date());
        finalDeadline = formatDateToYYYYMMDD(cycleInfo.cycleDeadline);
      }

      const resolvedHandoverCategory = inferHandoverCategoryFromTarget(
        activeFilingOpt?.deptName || selectedDepts[0] || profile?.dept,
        activeFilingOpt?.folderName,
        [title.trim(), ...myAssignedFilingDuties]
      );

      const res = await createDepartmentTask({
        title: title.trim(),
        description: description.trim() || (taskCategory === 'event' ? purpose : ''),
        attachments: finalAttachments.length > 0 ? finalAttachments : undefined,
        creatorEmail: (profile?.email || '').trim().toLowerCase(),
        creatorName: profile?.name || '교직원',
        creatorDept: selectedDepts[0] || profile?.dept || '소속',
        targetType,
        targetDept: targetDeptSummary,
        targetGrade: targetGradeSummary,
        targetEmails: targetRecipients.emails,
        // 전체 교직원 이름표가 아니라 실제 할당 대상자 이름만 저장
        targetNames: Object.fromEntries(
          targetRecipients.emails.map(em => [em, targetRecipients.names[em] || em.split('@')[0]])
        ),
        emailNotify: notifyByEmail,
        taskType: taskType as any,
        sheetsConfig,
        deadline: finalDeadline,
        status: 'active',
        addToHandover,
        handoverCategory: resolvedHandoverCategory,
        driveTargetFolderId: resolvedFolderIdFromApi || activeFilingOpt?.folderId || '',
        driveTargetFolderUrl: resolvedFolderUrlFromApi || activeFilingOpt?.folderUrl || '',
        driveTargetFolderLabel: activeFilingOpt?.label || '',
        driveTargetDeptName: activeFilingOpt?.deptName || '',
        driveTargetTaskName: activeFilingOpt?.folderName || '',
        category: taskCategory,
        routineConfig: routinePayload,
        eventDetails: eventPayload,
        eventSchedules: taskCategory === 'event' ? schedules : undefined
      });

      if (res.success) {
        // KIS 메신저 팝업은 createDepartmentTask 에서 공통 발송
        // 선택 시 수신 교사에게 이메일 알림 (업무 바로가기 링크 포함)
        let mailNote = '';
        if (notifyByEmail && res.id) {
          try {
            const mailRes = await sendDepartmentTaskEmailNotifications(
              {
                id: res.id,
                title: title.trim(),
                description: description.trim() || (taskCategory === 'event' ? purpose : ''),
                creatorName: profile?.name || '교직원',
                creatorDept: selectedDepts[0] || profile?.dept || '소속',
                creatorEmail: (profile?.email || '').trim().toLowerCase(),
                deadline: finalDeadline,
                targetEmails: targetRecipients.emails,
                taskType: taskType as any,
              },
              window.location.origin
            );
            mailNote = mailRes.failed > 0
              ? ` (이메일 ${mailRes.sent}건 발송, ${mailRes.failed}건 실패)`
              : ` (이메일 알림 ${mailRes.sent}건 발송)`;
          } catch (mailErr) {
            console.warn('[CreateTask] 이메일 알림 발송 실패:', mailErr);
            mailNote = ' (이메일 알림 발송 실패)';
          }
        }
        toast({ 
          title: taskCategory === 'routine' 
            ? '루틴(반복) 업무 등록 완료' 
            : taskCategory === 'event' 
              ? '행사 계획 생성 및 업무 할당 완료' 
              : '업무 생성 완료', 
          description: autoGeneratedSheetUrl 
            ? `Google Drive(${activeFilingOpt?.label || '선택 폴더'})에 업무 시트가 자동 생성되었으며, 총 ${targetRecipients.emails.length}명에게 할당되었습니다.`
            : `총 ${targetRecipients.emails.length}명에게 업무가 성공적으로 할당되었습니다.${mailNote}` 
        });
        setTitle('');
        setDescription('');
        setCustomSheetUrl('');
        setSelectedCustomEmails([]);
        setAddToHandover(true);
        setNotifyByEmail(false);
        userEditedFilingRef.current = false;
        onOpenChange(false);
      } else {
        toast({ variant: 'destructive', title: '생성 실패', description: res.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: '오류 발생', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleCustomEmail = (email: string) => {
    setSelectedCustomEmails(prev => 
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const selectAllCustom = () => {
    setSelectedCustomEmails(facultyOnlyList.map(t => t.email));
  };

  const clearAllCustom = () => {
    setSelectedCustomEmails([]);
  };

  const filteredCustomTeachers = useMemo(() => {
    if (!customSearchQuery.trim()) return facultyOnlyList;
    const q = customSearchQuery.trim().toLowerCase();
    return facultyOnlyList.filter(t => 
      t.name.toLowerCase().includes(q) || 
      (t.dept && t.dept.toLowerCase().includes(q)) || 
      t.email.toLowerCase().includes(q)
    );
  }, [facultyOnlyList, customSearchQuery]);

  // ───────── 작성 방식: 도움 받기(단계별 안내) / 직접 하기(전체 양식) ─────────
  // 두 방식은 같은 상태와 같은 handleSubmit을 공유하므로 생성 결과가 완전히 동일하다.
  const [createMode, setCreateMode] = useState<'choose' | 'guided' | 'manual'>('choose');
  const [guidedStepIdx, setGuidedStepIdx] = useState(0);
  useEffect(() => {
    if (open) {
      setCreateMode('choose');
      setGuidedStepIdx(0);
    }
  }, [open]);

  type GuidedStepKey =
    | 'category' | 'title' | 'details' | 'target' | 'method' | 'deadline'
    | 'description' | 'attachments' | 'folder' | 'handover' | 'email' | 'review';

  const guidedSteps: Array<{ key: GuidedStepKey; question: string; hint: string }> = useMemo(() => [
    { key: 'category', question: '업무 형태는 무엇입니까?', hint: '한 번만 요청하는 업무인지, 매주·매월 반복되는 업무인지, 행사 계획인지 골라주세요.' },
    { key: 'title', question: taskCategory === 'event' ? '행사(프로젝트) 이름을 쓰세요.' : '업무 제목을 쓰세요.', hint: '받는 선생님이 제목만 보고도 무슨 업무인지 알 수 있게 적어주세요.' },
    ...(taskCategory === 'routine'
      ? [{ key: 'details' as const, question: '반복 주기를 정하세요.', hint: '정해진 요일(날짜)마다 이번 주기 업무가 다시 요청됩니다.' }]
      : taskCategory === 'event'
        ? [{ key: 'details' as const, question: '행사 정보를 입력하세요.', hint: '일시, 장소, 일정표, 예산 등 행사 기본 정보를 적어주세요.' }]
        : []),
    { key: 'target', question: '할당 대상을 정하세요.', hint: '업무를 받을 선생님을 부서, 학년, 부장 그룹, 전체 또는 직접 선택으로 정할 수 있습니다.' },
    { key: 'method', question: '업무 해결 방식을 정하세요.', hint: '선생님들이 어떻게 제출할지 고르세요. 결과로 기안문까지 올려야 하면 [기안문 붙임 문서 자동 생성형]을 고르세요.' },
    { key: 'deadline', question: '언제 마감할지 정하세요.', hint: taskCategory === 'routine' ? '루틴 업무는 반복 주기에 맞춰 이번 주기 마감일이 자동으로 계산됩니다.' : '제출 마감 날짜를 고르세요.' },
    { key: 'description', question: '추가 안내 사항이 있으시면 적어주세요.', hint: '없으면 비워두고 [다음]을 누르세요.' },
    { key: 'attachments', question: '참고 자료를 등록하시겠습니까?', hint: '관련 공문이나 작성 서식(hwp, xlsx 등)이 있으면 첨부하세요. 없으면 [다음]을 누르세요.' },
    { key: 'folder', question: '생성 문서 저장 폴더를 확인해주세요.', hint: '이 업무에서 만들어지는 문서가 저장될 Google Drive 폴더입니다. 보통은 기본값(내 담당 업무 폴더) 그대로 두면 됩니다.' },
    { key: 'handover', question: '학년 말 인수인계 타임라인에 추가하시겠습니까?', hint: '업무가 끝나면(전원 제출 또는 완료/마감 처리) 내 인수인계 타임라인에 업무 제목과 일시가 자동으로 기록됩니다.' },
    { key: 'email', question: '대상 선생님께 이메일 알림을 보내시겠습니까?', hint: '이메일과 관계없이, 선생님이 접속하면 오른쪽 아래에 \'업무 요청이 있습니다.\' 알림이 표시됩니다.' },
    { key: 'review', question: '업무를 생성하시겠습니까?', hint: '작성한 내용을 확인하고, 고칠 부분이 있으면 [수정]을 누르세요.' },
  ], [taskCategory]);

  const isGuided = createMode === 'guided';
  const safeStepIdx = Math.min(guidedStepIdx, guidedSteps.length - 1);
  const currentGuidedStep = guidedSteps[safeStepIdx];
  /** 직접 하기에서는 모든 섹션, 도움 받기에서는 현재 단계 섹션만 보여준다 */
  const showSection = (key: GuidedStepKey) => !isGuided || currentGuidedStep.key === key;

  const validateGuidedStep = (key: GuidedStepKey): string | null => {
    if (key === 'title' && !title.trim()) return '업무(행사) 제목을 입력해주세요.';
    if (key === 'target' && targetRecipients.emails.length === 0) return '업무를 받을 교직원을 1명 이상 선택해주세요.';
    if (key === 'method') {
      if (taskType === 'sheets_custom' && !customSheetUrl.trim()) return '연결할 Google 문서/시트 링크(URL)를 입력해주세요.';
      if (taskType === 'html_draft' && draftColumns.every(c => !c.name.trim())) return '표 컬럼 항목을 최소 1개 이상 입력해주세요.';
      if (taskType === 'sheets_template' && templateColumns.every(c => !c.name.trim())) return '템플릿 컬럼 항목을 최소 1개 이상 입력해주세요.';
    }
    if (key === 'deadline' && !deadline) return '제출 마감 날짜를 선택해주세요.';
    return null;
  };

  const goGuidedNext = () => {
    const err = validateGuidedStep(currentGuidedStep.key);
    if (err) {
      toast({ variant: 'destructive', title: '입력이 필요합니다', description: err });
      return;
    }
    setGuidedStepIdx(Math.min(safeStepIdx + 1, guidedSteps.length - 1));
  };
  const goGuidedPrev = () => {
    if (safeStepIdx === 0) {
      setCreateMode('choose');
      return;
    }
    setGuidedStepIdx(safeStepIdx - 1);
  };
  const jumpToGuidedStep = (key: GuidedStepKey) => {
    const idx = guidedSteps.findIndex(st => st.key === key);
    if (idx >= 0) setGuidedStepIdx(idx);
  };

  // 도움 받기 모드에서는 Enter 키 등으로 폼이 제출되면 마지막 단계 전까지는 [다음]으로 처리
  const handleFormSubmit = (e: React.FormEvent) => {
    if (createMode === 'choose') {
      e.preventDefault();
      return;
    }
    if (isGuided && currentGuidedStep.key !== 'review') {
      e.preventDefault();
      goGuidedNext();
      return;
    }
    handleSubmit(e);
  };

  const CATEGORY_LABEL: Record<string, string> = { general: '일반 업무 요청', routine: '루틴 업무 요청 (주간/월간)', event: '행사 / 프로젝트 계획' };
  const TARGET_LABEL: Record<string, string> = { dept: '소속 부서원', grade: '학년 교사', head: '부장 그룹', all: '전체 교직원', custom: '직접 선택' };
  const METHOD_LABEL: Record<string, string> = {
    file_submission: '문서 / 파일 개별 제출형',
    acknowledgment: '단순 확인 완료형',
    simple_check: '단순 확인 완료형',
    text_response: '텍스트 응답형',
    sheets_custom: '사용자 문서 링크형',
    sheets_template: '표준 시트 양식 배포',
    html_draft: '기안문 붙임 문서 자동 생성형',
  };
  const reviewDeadline = (() => {
    if (taskCategory === 'routine') {
      const cfg: RoutineScheduleConfig = {
        cycle: routineCycle,
        dayOfWeek: routineCycle === 'weekly' ? routineDayOfWeek : undefined,
        dayOfMonth: routineCycle === 'monthly' ? routineDayOfMonth : undefined,
        time: routineAlarmTime,
        durationDays: routineDurationDays,
      };
      try {
        return `${formatDateToYYYYMMDD(calculateCurrentRoutineCycle(cfg, new Date()).cycleDeadline)} (이번 주기 자동 계산)`;
      } catch {
        return deadline;
      }
    }
    return deadline;
  })();
  const reviewTargetDetail =
    targetType === 'dept' ? selectedDepts.join(', ')
      : targetType === 'grade' ? selectedGrades.join(', ')
        : '';
  const reviewTargetNames = targetRecipients.emails
    .slice(0, 6)
    .map(em => targetRecipients.names[em] || em.split('@')[0])
    .join(', ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] p-0 flex flex-col overflow-hidden rounded-2xl">
        <DialogHeader className="p-4 sm:p-5 border-b shrink-0 bg-slate-50/90">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-slate-900">
              <ClipboardList className="w-5 h-5 text-indigo-600" />
              새 부서 / 학년 업무 요청 생성
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500 mt-0.5">
            일반 업무 배포, Google Sheets 동시 협업, 또는 기안문 직행 HTML 표 취합 업무를 생성합니다.
          </DialogDescription>

          {/* 최상단: 업무 양식 유형 탭 (3단 탭) — 직접 하기에서만 표시 (도움 받기는 첫 단계에서 질문) */}
          {createMode === 'manual' && (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-3">
            <button
              type="button"
              onClick={() => setTaskCategory('general')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                taskCategory === 'general'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">일반 업무 요청</span>
            </button>

            <button
              type="button"
              onClick={() => setTaskCategory('routine')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                taskCategory === 'routine'
                  ? 'bg-purple-600 text-white border-purple-600 shadow-sm ring-2 ring-purple-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Repeat className="w-3.5 h-3.5 shrink-0 text-purple-300" />
              <span className="truncate">루틴 업무 요청 (주간/월간)</span>
            </button>

            <button
              type="button"
              onClick={() => setTaskCategory('event')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                taskCategory === 'event'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span className="truncate">행사 / 프로젝트 계획</span>
            </button>
          </div>
          )}

          {/* 도움 받기: 진행 단계 표시 */}
          {isGuided && (
            <div className="pt-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-indigo-700">도움 받기 · {safeStepIdx + 1} / {guidedSteps.length} 단계</span>
                <button
                  type="button"
                  onClick={() => setCreateMode('manual')}
                  className="text-slate-500 hover:text-indigo-700 underline underline-offset-2"
                >
                  전체 양식으로 보기 (직접 하기)
                </button>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${((safeStepIdx + 1) / guidedSteps.length) * 100}%` }}
                />
              </div>
            </div>
          )}
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0">
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 scrollbar-thin">

            {/* ── 0. 작성 방식 선택: 도움 받기 / 직접 하기 ── */}
            {createMode === 'choose' && (
              <div className="space-y-3 py-2">
                <p className="text-sm font-bold text-slate-800">어떻게 업무 요청을 만들까요?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => { setGuidedStepIdx(0); setCreateMode('guided'); }}
                    className="p-5 rounded-2xl border-2 border-indigo-500 bg-indigo-50/80 text-left hover:bg-indigo-100/80 transition-all ring-2 ring-indigo-100"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-indigo-600" />
                      <span className="text-base font-black text-indigo-950">도움 받기</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-600 text-white">처음이라면 추천</span>
                    </div>
                    <p className="text-xs text-indigo-900/80 mt-2 leading-relaxed">
                      질문에 하나씩 답하면서 따라 하면 업무 요청이 완성됩니다. 마지막에 작성 결과를 확인하고 생성합니다.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('manual')}
                    className="p-5 rounded-2xl border-2 border-slate-200 bg-white text-left hover:bg-slate-50 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <Layers className="w-5 h-5 text-slate-600" />
                      <span className="text-base font-black text-slate-900">직접 하기</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      모든 항목이 한 화면에 있는 전체 양식에서 바로 작성합니다. 익숙한 분께 알맞습니다.
                    </p>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">두 방식 모두 똑같은 업무 요청이 만들어집니다.</p>
              </div>
            )}

            {createMode !== 'choose' && (<>

            {/* 도움 받기: 현재 단계 질문 */}
            {isGuided && (
              <div className="rounded-2xl bg-indigo-600 text-white p-4 shadow-sm">
                <p className="text-[11px] font-bold text-indigo-200">질문 {safeStepIdx + 1}</p>
                <p className="text-lg font-black leading-snug mt-0.5">{currentGuidedStep.question}</p>
                <p className="text-xs text-indigo-100 mt-1 leading-relaxed">{currentGuidedStep.hint}</p>
              </div>
            )}

            {/* 도움 받기 1단계: 업무 형태 선택 */}
            {isGuided && currentGuidedStep.key === 'category' && (
              <div className="grid grid-cols-1 gap-2">
                {([
                  { v: 'general', icon: <FileText className="w-5 h-5 text-indigo-600" />, label: '일반 업무 요청', desc: '한 번 요청하고 제출받는 업무 (예: 지도계획서 제출, 명단 취합)' },
                  { v: 'routine', icon: <Repeat className="w-5 h-5 text-purple-600" />, label: '루틴 업무 요청 (주간/월간)', desc: '매주 또는 매월 같은 날 반복되는 업무 (예: 정기 안전점검표, 주간 현황 입력)' },
                  { v: 'event', icon: <Trophy className="w-5 h-5 text-amber-500" />, label: '행사 / 프로젝트 계획', desc: '행사 일정·예산과 함께 학년별 세부계획을 받는 업무 (예: 체육대회, 현장체험)' },
                ] as const).map(opt => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setTaskCategory(opt.v)}
                    className={cn(
                      'p-4 rounded-xl border-2 text-left flex items-start gap-3 transition-all',
                      taskCategory === opt.v ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 bg-white hover:bg-slate-50'
                    )}
                  >
                    {opt.icon}
                    <span>
                      <span className="block text-sm font-black text-slate-900">{opt.label}</span>
                      <span className="block text-xs text-slate-600 mt-0.5">{opt.desc}</span>
                    </span>
                    {taskCategory === opt.v && <Check className="w-5 h-5 text-indigo-600 ml-auto shrink-0" />}
                  </button>
                ))}
              </div>
            )}
            
            {/* ── 1. 기본 정보 ── */}
            {showSection('title') && (<>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                {taskCategory === 'event' ? '행사 / 프로젝트 명 *' : '업무 제목 *'}
              </Label>
              <Input 
                placeholder={
                  taskCategory === 'event' 
                    ? "예: 2026학년도 초등 스포츠 데이(체육대회) 한마당 운영 계획" 
                    : taskCategory === 'routine'
                      ? "예: 교실 안전 및 소방시설 정기점검표 작성, 주간 감염병 현황 입력, 부장회의록 제출"
                      : "예: 2026학년도 1학기 방과후 지도계획서 제출, 3월 환경구성 점검 등"
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-10 text-sm rounded-xl font-medium"
                required
              />
            </div>
            </>)}

            {/* ── 루틴(반복) 업무 주기 설정 섹션 ── */}
            {taskCategory === 'routine' && showSection('details') && (
              <div className="p-3.5 sm:p-4 rounded-xl bg-purple-50/70 border border-purple-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Repeat className="w-4 h-4 text-purple-600" />
                    <Label className="text-xs font-bold text-purple-950">
                      루틴(반복) 업무 주기 및 자동 알림 설정
                    </Label>
                  </div>
                  <Badge className="bg-purple-600 text-white text-[10px] px-2 py-0.5 font-bold">
                    {routineCycle === 'weekly' ? '주간 정기 반복' : '월간 정기 반복'}
                  </Badge>
                </div>

                {/* 추천 프리셋 빠른 적용 버튼 */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-purple-800">추천 업무 템플릿 프리셋:</span>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTitle('교실 안전 및 소방시설 정기점검표 작성');
                        setDescription('매월 1일 각 학급 및 특별실 안전/소방 점검표를 작성하여 제출 바랍니다.');
                        setRoutineCycle('monthly');
                        setRoutineDayOfMonth(1);
                        setRoutineDurationDays(5);
                        setTargetType('grade');
                        setSelectedGrades(['1학년', '2학년', '3학년', '4학년', '5학년', '6학년']);
                      }}
                      className="h-6 px-2 text-[10px] font-bold bg-white text-purple-700 border-purple-200 hover:bg-purple-100"
                    >
                      안전 점검표 (월간 1일 · 전학년)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTitle('주간 감염병 발생 현황 및 보건 일지 입력');
                        setDescription('매주 월요일 주간 감염병(수족구, 독감 등) 유증상자 현황을 입력해주세요.');
                        setRoutineCycle('weekly');
                        setRoutineDayOfWeek(1);
                        setRoutineDurationDays(4);
                        setTargetType('grade');
                        setSelectedGrades(['1학년', '2학년', '3학년', '4학년', '5학년', '6학년']);
                      }}
                      className="h-6 px-2 text-[10px] font-bold bg-white text-purple-700 border-purple-200 hover:bg-purple-100"
                    >
                      감염병 현황 (주간 월요일 · 전학년)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTitle('주간 부장 회의록 작성 및 안건 제출');
                        setDescription('각 부서 및 학년별 주간 회의 결과를 작성하여 제출 바랍니다.');
                        setRoutineCycle('weekly');
                        setRoutineDayOfWeek(2);
                        setRoutineDurationDays(3);
                        setTargetType('head');
                      }}
                      className="h-6 px-2 text-[10px] font-bold bg-white text-purple-700 border-purple-200 hover:bg-purple-100"
                    >
                      부장 회의록 (주간 화요일 · 부장 그룹)
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {/* 반복 주기 선택 */}
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">반복 주기 *</Label>
                    <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-lg border border-purple-200">
                      <button
                        type="button"
                        onClick={() => setRoutineCycle('weekly')}
                        className={cn(
                          "py-1 text-xs font-bold rounded-md transition-all",
                          routineCycle === 'weekly' ? "bg-purple-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        주간 (매주)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRoutineCycle('monthly')}
                        className={cn(
                          "py-1 text-xs font-bold rounded-md transition-all",
                          routineCycle === 'monthly' ? "bg-purple-600 text-white shadow-2xs" : "text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        월간 (매월)
                      </button>
                    </div>
                  </div>

                  {/* 반복 기준 요일/일자 */}
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">
                      {routineCycle === 'weekly' ? '시작/알림 요일 *' : '시작/알림 일자 *'}
                    </Label>
                    {routineCycle === 'weekly' ? (
                      <Select 
                        value={String(routineDayOfWeek)} 
                        onValueChange={(v) => setRoutineDayOfWeek(Number(v))}
                      >
                        <SelectTrigger className="h-8 text-xs rounded-lg bg-white border-purple-200 font-semibold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">매주 월요일 (주초)</SelectItem>
                          <SelectItem value="2">매주 화요일</SelectItem>
                          <SelectItem value="3">매주 수요일</SelectItem>
                          <SelectItem value="4">매주 목요일</SelectItem>
                          <SelectItem value="5">매주 금요일 (주말 전)</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Select 
                        value={String(routineDayOfMonth)} 
                        onValueChange={(v) => setRoutineDayOfMonth(Number(v))}
                      >
                        <SelectTrigger className="h-8 text-xs rounded-lg bg-white border-purple-200 font-semibold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 5, 10, 15, 20, 25, 28].map(day => (
                            <SelectItem key={day} value={String(day)}>
                              매월 {day}일 {day === 1 ? '(월초)' : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  {/* 제출 소요 기간(일) */}
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">제출 기한 (소요 일수) *</Label>
                    <Select 
                      value={String(routineDurationDays)} 
                      onValueChange={(v) => setRoutineDurationDays(Number(v))}
                    >
                      <SelectTrigger className="h-8 text-xs rounded-lg bg-white border-purple-200 font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2">시작 후 2일 이내</SelectItem>
                        <SelectItem value="3">시작 후 3일 이내</SelectItem>
                        <SelectItem value="5">시작 후 5일 이내 (권장)</SelectItem>
                        <SelectItem value="7">시작 후 7일 이내 (1주일)</SelectItem>
                        <SelectItem value="10">시작 후 10일 이내</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <p className="text-[10.5px] text-purple-700 bg-purple-100/60 p-2 rounded-lg leading-relaxed">
                  💡 <strong>루틴 자동화 안내</strong>: 연초에 1번 등록해 두면, 주초/월초마다 해당 교직원의 전자결재 대시보드(수신함) '나의 업무' 상단에 알림 배너가 자동으로 표출되고 제출 마감일이 주기별로 자동 갱신됩니다.
                </p>
              </div>
            )}

            {/* ── 행사 전용 추가 양식 섹션 (시작/종료일, 장소, 유형, 방침, 일정표, 예산) ── */}
            {taskCategory === 'event' && showSection('details') && (
              <EventDetailsSection
                eventType={eventType}
                setEventType={setEventType}
                startDate={startDate}
                setStartDate={setStartDate}
                endDate={endDate}
                setEndDate={setEndDate}
                location={location}
                setLocation={setLocation}
                purpose={purpose}
                setPurpose={setPurpose}
                schedules={schedules}
                onAddScheduleItem={addScheduleItem}
                onUpdateScheduleItem={updateScheduleItem}
                onRemoveScheduleItem={removeScheduleItem}
                budgets={budgets}
                totalBudget={totalBudget}
                onAddBudgetItem={addBudgetItem}
                onUpdateBudgetItem={updateBudgetItem}
                onRemoveBudgetItem={removeBudgetItem}
              />
            )}

            {/* ── 2. 업무 할당 대상 그룹 선택 ── */}
            {showSection('target') && (<>
            <div className="space-y-2.5 pt-1">
              <Label className="text-xs font-bold text-slate-700">
                {taskCategory === 'event' ? '세부 계획/시나리오 작성 요청 대상 *' : '업무 할당 대상 그룹 *'}
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
                <button 
                  type="button"
                  onClick={() => setTargetType('dept')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    targetType === 'dept' 
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>소속 부서원</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setTargetType('grade')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    targetType === 'grade' 
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span>학년 교사</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setTargetType('head')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    targetType === 'head' 
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm ring-2 ring-purple-200' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                  title="행정 부서 부장, 학년 부장, 교무부장 일괄 지정"
                >
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span>부장 그룹</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setTargetType('all')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    targetType === 'all' 
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>전체 교직원</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setTargetType('custom')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    targetType === 'custom' 
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>직접 선택</span>
                </button>
              </div>

              {/* Sub-selector A: 부서 복수 선택 */}
              {targetType === 'dept' && (
                <div className="p-3 bg-slate-50/90 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">대상 부서 다중 선택 ({selectedDepts.length}개 선택됨):</span>
                    <div className="flex gap-1.5">
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={selectAllDepts}
                        className="h-6 px-2 text-[10px] font-semibold bg-white"
                      >
                        전체 부서
                      </Button>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={clearAllDepts}
                        className="h-6 px-2 text-[10px] font-semibold bg-white"
                      >
                        선택 해제
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {allDepartments.map((deptName) => {
                      const isSelected = selectedDepts.includes(deptName);
                      return (
                        <button
                          key={deptName}
                          type="button"
                          onClick={() => toggleDept(deptName)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          {deptName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sub-selector B: 학년 교사 복수 선택 */}
              {targetType === 'grade' && (
                <div className="p-3 bg-slate-50/90 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">대상 학년 다중 선택 ({selectedGrades.length}개 선택됨):</span>
                    <div className="flex flex-wrap gap-1">
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setGradePreset('low')}
                        className="h-6 px-1.5 text-[10px] font-semibold bg-white"
                      >
                        1~2학년
                      </Button>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setGradePreset('mid')}
                        className="h-6 px-1.5 text-[10px] font-semibold bg-white"
                      >
                        3~4학년
                      </Button>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setGradePreset('high')}
                        className="h-6 px-1.5 text-[10px] font-semibold bg-white"
                      >
                        5~6학년
                      </Button>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setGradePreset('all')}
                        className="h-6 px-1.5 text-[10px] font-semibold bg-white"
                      >
                        전 학년
                      </Button>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setGradePreset('none')}
                        className="h-6 px-1.5 text-[10px] font-semibold bg-white"
                      >
                        해제
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
                    {ALL_GRADES.map((g) => {
                      const isSelected = selectedGrades.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => toggleGrade(g)}
                          className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-0.5 border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            <span>{g}</span>
                          </div>
                          <span className={`text-[10px] font-normal ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>담임 및 부장</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sub-selector C: 직접 선택 */}
              {targetType === 'custom' && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <Input 
                      placeholder="교직원 이름 또는 소속 부서 검색..." 
                      value={customSearchQuery} 
                      onChange={(e) => setCustomSearchQuery(e.target.value)} 
                      className="h-8 text-xs rounded-lg flex-1"
                    />
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      onClick={selectAllCustom}
                      className="h-8 px-2 text-[11px] font-semibold shrink-0"
                    >
                      전체선택
                    </Button>
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      onClick={clearAllCustom}
                      className="h-8 px-2 text-[11px] font-semibold shrink-0"
                    >
                      선택해제
                    </Button>
                  </div>

                  <div className="border rounded-xl p-2 max-h-44 overflow-y-auto space-y-1 bg-white text-xs scrollbar-thin shadow-2xs">
                    {filteredCustomTeachers.map((t) => {
                      const isChecked = selectedCustomEmails.includes(t.email);
                      return (
                        <div 
                          key={t.email}
                          onClick={() => toggleCustomEmail(t.email)}
                          className="flex items-center justify-between p-1.5 rounded-lg hover:bg-indigo-50/60 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              className="w-4 h-4 rounded text-indigo-600 pointer-events-none accent-indigo-600"
                            />
                            <span className="font-semibold text-slate-800">{t.name}</span>
                            <span className="text-[11px] text-slate-400">({t.dept || '교직원'})</span>
                          </div>
                        </div>
                      );
                    })}

                    {filteredCustomTeachers.length === 0 && (
                      <div className="text-center py-4 text-slate-400 text-xs">
                        {customSearchQuery ? '검색된 교직원이 없습니다.' : '등록된 교직원이 없습니다.'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Recipient summary badge */}
              <div className="flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50/80 p-2.5 rounded-xl font-medium">
                <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  할당 대상: <strong>총 {targetRecipients.emails.length}명</strong>의 교직원이 업무를 부여받습니다.
                  {targetType === 'head' && (
                    <span className="ml-1.5 text-purple-700 font-semibold">(부장 그룹: 행정부서 부장, 학년부장, 교무부장 일괄 포함)</span>
                  )}
                  {targetType === 'grade' && selectedGrades.length > 0 && (
                    <span className="ml-1.5 text-indigo-600 font-semibold">({selectedGrades.join(', ')})</span>
                  )}
                  {targetType === 'dept' && selectedDepts.length > 0 && (
                    <span className="ml-1.5 text-indigo-600 font-semibold">({selectedDepts.join(', ')})</span>
                  )}
                </span>
              </div>
            </div>
            </>)}

            {/* ── 3. 업무 해결 방식 (구글 시트 3종 스마트 프리셋) ── */}
            {showSection('method') && (<>
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  업무 해결 방식 (협업 및 제출 양식 선택) *
                </Label>
              </div>

              {/* 5가지 해결 방식 카드 그리드 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* 1. 파일 제출형 */}
                <button
                  type="button"
                  onClick={() => setTaskType('file_submission')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    taskType === 'file_submission'
                      ? 'bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm">📁</span>
                    <span className="text-xs font-bold text-slate-800">문서 / 파일 개별 제출형</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    배포된 서식 파일(한글 hwp, 엑셀 xlsx 등)을 내려받아 작성하거나 개별 파일을 작성하여 업로드합니다.
                  </p>
                </button>

                {/* 2. 단순 확인형 */}
                <button
                  type="button"
                  onClick={() => setTaskType('acknowledgment')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    taskType === 'acknowledgment'
                      ? 'bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm">✓</span>
                    <span className="text-xs font-bold text-slate-800">단순 확인 완료형</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    지침이나 공지사항 확인 후 [확인 완료] 원클릭 체크로 해결합니다.
                  </p>
                </button>

                {/* 3. 사용자 문서 링크형 (시트, 슬라이드, 설문지 등) */}
                <button
                  type="button"
                  onClick={() => setTaskType('sheets_custom')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    taskType === 'sheets_custom'
                      ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-800">사용자 문서 링크형</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Google Sheets, Docs, Slides 또는 설문지(Google Forms) URL을 연결하여 교원들이 협업하거나 응답합니다.
                  </p>
                </button>

                {/* 4. 표준 시트 양식 배포 */}
                <button
                  type="button"
                  onClick={() => setTaskType('sheets_template')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    taskType === 'sheets_template'
                      ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Table className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-800">표준 시트 양식 배포</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    행사 계획, 예산/물품 신청 등 시스템 표준 시트 양식을 중앙 드라이브에 자동 생성하여 배포합니다.
                  </p>
                </button>

                {/* 5. 기안문 붙임 문서 자동 생성형 */}
                <button
                  type="button"
                  onClick={() => setTaskType('html_draft')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between sm:col-span-2 ${
                    taskType === 'html_draft'
                      ? 'bg-indigo-50/90 border-indigo-600 ring-2 ring-indigo-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-bold text-slate-900">기안문 붙임 문서 자동 생성형</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-600 text-white rounded-full">기안문 작성 연동</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    교원들의 입력 결과가 공문서 무테 표로 자동 취합되어, [기안문 상신] 클릭 시 본문 및 [붙임] 서식으로 100% 직행합니다.
                  </p>
                </button>
              </div>

              {/* 업무 결과 처리 방식 안내 — 기안문이 만들어지는 업무인지 자료 취합으로 끝나는 업무인지 명확히 구분 */}
              {(taskType === 'html_draft' || taskCategory === 'event') ? (
                <div className="p-3 rounded-xl border border-indigo-300 bg-indigo-50 text-indigo-950 space-y-1">
                  <p className="text-xs font-black flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    결과 처리: 취합 후 기안문 작성 (전자결재 연동)
                  </p>
                  <p className="text-[11px] leading-relaxed text-indigo-800">
                    {taskType === 'html_draft'
                      ? '① 교사들이 아래 표 항목대로 행을 입력·제출 → ② 요청자가 [요청 업무 > 취합 현황]에서 [기안문 상신] 클릭 → ③ 새 기안 작성 화면이 열리며 본문과 [붙임] 취합표가 자동 입력됩니다. 결재선 지정·상신은 요청자가 직접 합니다.'
                      : '① 학년별 세부계획 제출 → ② 요청자가 [취합 현황]에서 [기안문 상신] 클릭 → ③ 행사 계획 기안문(본문 + 붙임 계획서)이 새 기안 작성 화면에 자동 입력됩니다.'}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 space-y-1">
                  <p className="text-xs font-black flex items-center gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
                    결과 처리: 자료 취합으로 종료 (기안문 생성 없음)
                  </p>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    제출 현황만 모아 확인하는 업무입니다. 취합 결과로 기안문(결재)까지 올려야 한다면 <strong>[기안문 붙임 문서 자동 생성형]</strong>을 선택하세요.
                  </p>
                </div>
              )}

              <TaskTypeConfigSection
                taskType={taskType}
                customSheetUrl={customSheetUrl}
                setCustomSheetUrl={setCustomSheetUrl}
                systemTemplates={systemTemplates}
                selectedTemplateId={selectedTemplateId}
                setSelectedTemplateId={setSelectedTemplateId}
                templateColumns={templateColumns}
                isSavingTemplate={isSavingTemplate}
                onSaveCurrentAsSchoolTemplate={handleSaveCurrentAsSchoolTemplate}
                onTemplateResetToOriginal={handleTemplateResetToOriginal}
                onTemplateClearColumns={handleTemplateClearColumns}
                onTemplateAddColumn={handleTemplateAddColumn}
                onTemplateMoveColumn={handleTemplateMoveColumn}
                onTemplateUpdateColumn={handleTemplateUpdateColumn}
                onTemplateRemoveColumn={handleTemplateRemoveColumn}
                draftColumns={draftColumns}
                onApplyPreset={handleApplyPreset}
                onClearColumns={handleClearColumns}
                onAddColumn={handleAddColumn}
                onMoveColumn={handleMoveColumn}
                onUpdateColumn={handleUpdateColumn}
                onRemoveColumn={handleRemoveColumn}
              />
            </div>
            </>)}

            {/* ── 4. 마감 기한 및 세부 안내 ── */}
            {(showSection('deadline') || showSection('description')) && (
            <div className={cn('grid grid-cols-1 gap-3 pt-1', !isGuided && 'sm:grid-cols-2')}>
              {showSection('deadline') && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">제출 마감 일시 *</Label>
                <Input 
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="h-9 text-xs rounded-xl font-medium"
                  required
                />
              </div>
              )}

              {showSection('description') && (
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">추가 안내 사항 (선택)</Label>
                <Input 
                  placeholder="예: 각 학년부장님께서 취합 후 최종 제출 바랍니다."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-9 text-xs rounded-xl"
                />
              </div>
              )}
            </div>
            )}

            {/* ── 5. 업무 참고자료 (이미지, PDF, 관련 공문 문서 등) ── */}
            {showSection('attachments') && (<>
            <div className="space-y-2 pt-2 border-t border-slate-200/80">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                    업무 참고자료 등록 (선택)
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    교원들이 업무 전 확인할 관련 공문, 안내 자료 또는 <strong>작성용 제출 서식 파일(한글 hwp, 엑셀 xlsx 등)</strong>을 등록하세요. 교원들은 이 서식을 내려받아 작성 후 제출할 수 있습니다.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDrivePickerOpen(true)}
                    className="h-7 px-2.5 text-xs font-bold text-indigo-700 bg-indigo-50/70 border-indigo-200 hover:bg-indigo-100 flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5 mr-0.5 text-indigo-600" />
                    <span>Google Drive 연결</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => attachmentInputRef.current?.click()}
                    disabled={isUploadingAttachment}
                    className="h-7 px-2.5 text-xs font-bold text-slate-700 bg-white border-slate-300 hover:bg-slate-100 flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    {isUploadingAttachment ? (
                      <Loader2 className="w-3 h-3 animate-spin mr-1" />
                    ) : (
                      <FileUp className="w-3 h-3 mr-1" />
                    )}
                    <span>파일 첨부</span>
                  </Button>
                </div>
                <input
                  type="file"
                  ref={attachmentInputRef}
                  onChange={handleAttachmentUpload}
                  multiple
                  accept="image/*,.pdf,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  className="hidden"
                />
              </div>

              {/* 첨부된 파일 목록 */}
              {attachments.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {attachments.map((att, idx) => {
                    const isImage = !att.isGoogleDrive && (att.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(att.name));
                    const isPdf = att.isGoogleDrive ? att.driveFileType === 'pdf' : (att.type === 'application/pdf' || /\.pdf$/i.test(att.name));
                    const driveInfo = att.isGoogleDrive ? getDriveTypeInfo(att.driveFileType) : null;

                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-indigo-100 shadow-2xs group"
                      >
                        {att.isGoogleDrive ? (
                          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border", driveInfo?.bgColor, driveInfo?.borderColor)}>
                            {att.driveFileType === 'sheet' && <FileSpreadsheet className="w-4 h-4 text-emerald-700" />}
                            {att.driveFileType === 'doc' && <FileText className="w-4 h-4 text-blue-700" />}
                            {att.driveFileType === 'slide' && <Presentation className="w-4 h-4 text-amber-700" />}
                            {att.driveFileType === 'folder' && <Folder className="w-4 h-4 text-indigo-700" />}
                            {att.driveFileType === 'pdf' && <span className="text-[9px] font-black text-rose-700">PDF</span>}
                            {(!att.driveFileType || att.driveFileType === 'file') && <HardDrive className="w-4 h-4 text-slate-700" />}
                          </div>
                        ) : isImage ? (
                          <div className="w-8 h-8 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                            <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                          </div>
                        ) : isPdf ? (
                          <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-[10px] font-black text-rose-600">
                            PDF
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0 text-indigo-600">
                            <FileText className="w-4 h-4" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-800 truncate" title={att.name}>
                              {att.name}
                            </p>
                            {att.isGoogleDrive && (
                              <Badge className={cn("text-[9px] px-1 py-0 h-3.5 shrink-0", driveInfo?.badgeColor)}>
                                {driveInfo?.label}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400">
                            {att.isGoogleDrive ? 'Google Drive 클라우드 문서' : (att.size ? `${(att.size / 1024).toFixed(1)} KB` : '첨부 문서')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-slate-400 hover:text-indigo-600 rounded-md hover:bg-slate-100"
                            title="새 창에서 열기"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-2 p-2.5 border border-dashed border-slate-300 rounded-xl bg-slate-50/50 text-xs text-slate-500">
                  <div 
                    onClick={() => attachmentInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 hover:text-indigo-600 hover:bg-indigo-50/50 rounded-lg cursor-pointer transition-colors w-full sm:w-auto"
                  >
                    <FileUp className="w-4 h-4 text-slate-400" />
                    <span>로컬 파일(이미지, PDF, 문서) 첨부</span>
                  </div>
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <div
                    onClick={() => setDrivePickerOpen(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 text-indigo-700 hover:bg-indigo-50/80 rounded-lg cursor-pointer transition-colors font-semibold w-full sm:w-auto"
                  >
                    <HardDrive className="w-4 h-4 text-indigo-600" />
                    <span>Google Drive 문서/스프레드시트 연결</span>
                  </div>
                </div>
              )}
            </div>
            </>)}

            {/* ── 6. 생성 문서 저장 폴더 & 학년 말 인수인계 타임라인 자동 추가 ── */}
            {(showSection('folder')) && (
            <div className={cn(!isGuided && 'pt-2 border-t border-slate-200/80')}>
              <DriveFilingHandoverCard
                compact
                hideHandover={isGuided}
                options={filingOptions}
                selectedValue={selectedFilingValue}
                selectedOption={selectedFilingOption}
                onSelectFolder={(val) => {
                  if (!val) return;
                  const matched = filingOptions.find(o => o.value === val) || null;
                  if (!matched) return;
                  userEditedFilingRef.current = true;
                  setSelectedFilingValue(matched.value);
                }}
                addToHandover={addToHandover}
                onToggleAddToHandover={(checked) => setAddToHandover(!!checked)}
                driveEnabled={driveConfig?.enabled !== false}
                idSuffix="dept_task"
                folderTitle="생성 문서 저장 폴더 (Google Drive)"
                folderHelpText="이 업무 요청에서 생성·연계되는 문서가 선택한 폴더에 저장됩니다. (기본: 내 담당 업무 폴더)"
                handoverLabel="학년 말 인수인계 타임라인에 추가"
                handoverHelpText="대상자 전원이 제출하거나 요청자가 [완료]/[마감] 처리하면, 요청자(본인)의 학년 말 인수인계 타임라인에 업무 제목과 일시가 자동 추가됩니다."
              />
            </div>
            )}

            {/* 도움 받기: 인수인계 / 이메일 예·아니오 선택 */}
            {isGuided && (currentGuidedStep.key === 'handover' || currentGuidedStep.key === 'email') && (() => {
              const isHandover = currentGuidedStep.key === 'handover';
              const value = isHandover ? addToHandover : notifyByEmail;
              const setValue = (v: boolean) => (isHandover ? setAddToHandover(v) : setNotifyByEmail(v));
              const options = isHandover
                ? [
                    { v: true, label: '예, 추가합니다', desc: '업무가 끝나면 내 인수인계 타임라인에 자동 기록됩니다. (권장)' },
                    { v: false, label: '아니요', desc: '인수인계 타임라인에 기록하지 않습니다.' },
                  ]
                : [
                    { v: true, label: '예, 이메일도 보냅니다', desc: '대상 선생님께 [업무 확인 및 제출하러 가기] 링크가 담긴 메일을 보냅니다.' },
                    { v: false, label: '아니요', desc: '앱 안 알림(오른쪽 아래 팝업, NEW 배지)만 표시합니다.' },
                  ];
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {options.map(opt => (
                    <button
                      key={String(opt.v)}
                      type="button"
                      onClick={() => setValue(opt.v)}
                      className={cn(
                        'p-4 rounded-xl border-2 text-left transition-all',
                        value === opt.v ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 bg-white hover:bg-slate-50'
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-black text-slate-900">
                        {value === opt.v && <Check className="w-4 h-4 text-indigo-600" />}
                        {opt.label}
                      </span>
                      <span className="block text-xs text-slate-600 mt-1">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* ── 7. 수신 교사 이메일 알림 (선택) ── */}
            {!isGuided && (
            <label
              htmlFor="dept_task_notify_email"
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-white cursor-pointer hover:bg-slate-50"
            >
              <input
                id="dept_task_notify_email"
                type="checkbox"
                checked={notifyByEmail}
                onChange={(e) => setNotifyByEmail(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-indigo-600 cursor-pointer"
              />
              <span className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-indigo-600" />
                  할당 대상 교사에게 이메일 알림 보내기
                </span>
                <span className="block text-[11px] text-slate-500">
                  메일에 [업무 확인 및 제출하러 가기] 링크가 포함됩니다. 이메일과 별도로, 대상 교사가 접속하면 오른쪽 아래에 &apos;업무 요청이 있습니다.&apos; 알림이 항상 표시됩니다.
                </span>
              </span>
            </label>
            )}

            {/* 도움 받기 마지막 단계: 최종 작성 결과 */}
            {isGuided && currentGuidedStep.key === 'review' && (
              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
                {([
                  { key: 'category', label: '업무 형태', value: CATEGORY_LABEL[taskCategory] },
                  { key: 'title', label: taskCategory === 'event' ? '행사 이름' : '업무 제목', value: title.trim() || '(미입력)' },
                  ...(taskCategory === 'routine'
                    ? [{ key: 'details', label: '반복 주기', value: routineCycle === 'weekly'
                        ? `매주 ${['일', '월', '화', '수', '목', '금', '토'][routineDayOfWeek]}요일 ${routineAlarmTime}`
                        : `매월 ${routineDayOfMonth}일 ${routineAlarmTime}` }]
                    : taskCategory === 'event'
                      ? [{ key: 'details', label: '행사 정보', value: [startDate && endDate ? `${startDate} ~ ${endDate}` : startDate, location].filter(Boolean).join(' · ') || '(미입력)' }]
                      : []),
                  { key: 'target', label: '할당 대상', value: `${TARGET_LABEL[targetType]}${reviewTargetDetail ? ` (${reviewTargetDetail})` : ''} · 총 ${targetRecipients.emails.length}명${reviewTargetNames ? ` — ${reviewTargetNames}${targetRecipients.emails.length > 6 ? ' 외' : ''}` : ''}` },
                  { key: 'method', label: '업무 해결 방식', value: `${METHOD_LABEL[taskType] || taskType}${taskType === 'html_draft' ? ` · 표 항목: ${draftColumns.map(c => c.name.trim()).filter(Boolean).join(', ')}` : ''}${taskType === 'html_draft' || taskCategory === 'event' ? ' → 취합 후 기안문 작성' : ' → 자료 취합으로 종료'}` },
                  { key: 'deadline', label: '마감', value: reviewDeadline || '(미입력)' },
                  { key: 'description', label: '추가 안내', value: description.trim() || '없음' },
                  { key: 'attachments', label: '참고 자료', value: attachments.length > 0 ? `${attachments.length}건 — ${attachments.map(a => a.name).join(', ')}` : '없음' },
                  { key: 'folder', label: '저장 폴더', value: selectedFilingOption?.label || '기본 폴더' },
                  { key: 'handover', label: '인수인계 타임라인', value: addToHandover ? '추가함' : '추가 안 함' },
                  { key: 'email', label: '이메일 알림', value: notifyByEmail ? '보냄' : '보내지 않음' },
                ] as Array<{ key: GuidedStepKey; label: string; value: string }>).map(row => (
                  <div key={row.key} className="flex items-start gap-3 px-3.5 py-2.5">
                    <span className="w-24 shrink-0 font-bold text-slate-500">{row.label}</span>
                    <span className="flex-1 text-slate-900 font-medium break-keep">{row.value}</span>
                    <button
                      type="button"
                      onClick={() => jumpToGuidedStep(row.key)}
                      className="shrink-0 text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      수정
                    </button>
                  </div>
                ))}
              </div>
            )}
            </>)}
          </div>

          <DialogFooter className="p-3.5 sm:p-4 border-t bg-slate-50/90 shrink-0 flex items-center justify-between sm:justify-end gap-2">
            {createMode === 'manual' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCreateMode('choose')}
                className="h-8 px-2.5 text-xs font-bold rounded-xl text-slate-500 sm:mr-auto"
              >
                ← 방식 선택
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3.5 text-xs font-bold rounded-xl"
            >
              취소
            </Button>
            {isGuided && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={goGuidedPrev}
                className="h-8 px-3.5 text-xs font-bold rounded-xl"
              >
                {safeStepIdx === 0 ? '← 방식 선택' : '← 이전'}
              </Button>
            )}
            {isGuided && currentGuidedStep.key !== 'review' && (
              <Button
                type="button"
                size="sm"
                onClick={goGuidedNext}
                className="h-8 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs"
              >
                다음 →
              </Button>
            )}
            {(createMode === 'manual' || (isGuided && currentGuidedStep.key === 'review')) && (
            <Button
              type="submit" 
              size="sm" 
              disabled={isSubmitting}
              className="h-8 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  업무 생성 중...
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  {isGuided
                    ? '예, 업무를 생성합니다'
                    : taskCategory === 'event' ? '행사 계획 생성 및 업무 할당' : '업무 할당 및 요청 생성'}
                </>
              )}
            </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
      <GoogleDrivePickerModal
        open={drivePickerOpen}
        onOpenChange={setDrivePickerOpen}
        onSelect={handleSelectDriveAttachment}
      />
    </Dialog>
  );
}
