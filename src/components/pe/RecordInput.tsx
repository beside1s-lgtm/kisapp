'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { addOrUpdateRecord, addOrUpdateRecords, getSchoolByName } from '@/lib/services/peService';
import { Student, MeasurementItem, MeasurementRecord, TeamGroup, SportsClub, MeasurementPeriod } from '@/lib/pe/types';
import { exportToExcel } from '@/lib/services/peService';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Youtube,
  Eye,
  EyeOff,
  ClipboardList,
  Loader2,
  Calculator,
  Save,
  Search,
  Calendar as CalendarIcon,
  X,
  Download,
  Upload,
  CheckCircle2,
  Play,
  Maximize2,
  Sparkles,
  Award,
  Layers,
  LayoutGrid,
  TrendingUp,
  Users,
  Check,
  Clock,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { papsGradeStandards, BMI_EVALUATION_STANDARDS, getBmiStatusText, getBmiGrade } from '@/lib/pe/paps';
import { useTranslation } from '@/hooks/use-translation';
import { importRecordExcel, HEIGHT_HEADER, WEIGHT_HEADER } from '@/components/pe/record-input/recordExcelImport';

interface RecordInputProps {
  allStudents: Student[];
  allItems: MeasurementItem[];
  allRecords: MeasurementRecord[];
  onRecordUpdate: (records: MeasurementRecord[] | string, action: 'update' | 'delete') => void;
  allTeamGroups: TeamGroup[];
  sportsClubs: SportsClub[];
}

const calculateBmi = (height?: string, weight?: string) => {
  const h = parseFloat(height || '');
  const w = parseFloat(weight || '');
  if (!isNaN(h) && !isNaN(w) && h > 0 && w > 0) {
    const hMeter = h / 100;
    return (w / (hMeter * hMeter)).toFixed(2);
  }
  return '';
};

// PAPS 표준 공식 측정 영상 Fallback 링크 맵
const PAPS_VIDEO_MAP: Record<string, string> = {
  '왕복오래달리기': 'https://www.youtube.com/watch?v=kY1w6m3Q_L0',
  '50m 달리기': 'https://www.youtube.com/watch?v=Gk3_Z8v1WqA',
  '윗몸 말아올리기': 'https://www.youtube.com/watch?v=n5LwW0Q3B_c',
  '앉아윗몸앞으로굽히기': 'https://www.youtube.com/watch?v=w9_t2H8b_aU',
  '제자리 멀리뛰기': 'https://www.youtube.com/watch?v=A3_k9L1yI00',
  '체질량지수(BMI)': 'https://www.youtube.com/watch?v=n_Q3_Z8v1W0',
  '팔굽혀펴기': 'https://www.youtube.com/watch?v=n5LwW0Q3B_c',
  '무릎 대고 팔굽혀펴기': 'https://www.youtube.com/watch?v=n5LwW0Q3B_c',
  '오래달리기-걷기': 'https://www.youtube.com/watch?v=kY1w6m3Q_L0',
  '스텝검사': 'https://www.youtube.com/watch?v=kY1w6m3Q_L0',
  '악력': 'https://www.youtube.com/watch?v=n5LwW0Q3B_c',
};

export default function RecordInput({
  allStudents,
  allItems,
  allRecords,
  onRecordUpdate,
  allTeamGroups,
  sportsClubs
}: RecordInputProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const school = 'KISH';
  const { toast } = useToast();

  const activeItems = useMemo(() => {
    const valid = allItems.filter(item => !item.isArchived && !item.isDeactivated);
    const weekItems = valid.filter(item => item.isMeasurementWeek);
    return weekItems.length > 0 ? weekItems : valid;
  }, [allItems]);

  const { grades, classNumsByGrade } = useMemo(() => {
    const gradesList = [...new Set(allStudents.map(s => String(s.grade || '')).filter(Boolean))].sort((a, b) => parseInt(a) - parseInt(b));
    const classMap: Record<string, string[]> = {};
    gradesList.forEach(grade => {
      classMap[grade] = [...new Set(allStudents.filter(s => String(s.grade) === String(grade)).map(s => String(s.classNum || '')).filter(Boolean))].sort((a, b) => parseInt(a) - parseInt(b));
    });
    return { grades: gradesList, classNumsByGrade: classMap };
  }, [allStudents]);

  const [activeTab, setActiveTab] = useState<'batch' | 'individual'>('batch');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [selectedItemName, setSelectedItemName] = useState('');
  const [recordValue, setRecordValue] = useState('');
  const [recordDate, setRecordDate] = useState<Date | undefined>(new Date());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedClassNum, setSelectedClassNum] = useState('all');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [batchRecordItem, setBatchRecordItem] = useState('');
  const [batchRecordDate, setBatchRecordDate] = useState<Date | undefined>(new Date());
  const [isToolbarCollapsed, setIsToolbarCollapsed] = useState(false);

  // 우측 패널 뷰 모드 ('all' | 'standards' | 'video')
  const [rightPanelViewMode, setRightPanelViewMode] = useState<'all' | 'standards' | 'video'>('all');
  // BMI 기준표 전용 성별 탭 ('all' | 'male' | 'female')
  const [bmiStandardGenderTab, setBmiStandardGenderTab] = useState<'all' | 'male' | 'female'>('all');

  const [batchRecords, setBatchRecords] = useState<{ [studentId: string]: { value?: string; height?: string; weight?: string } }>({});
  const [isBatchSubmitting, setIsBatchSubmitting] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // 우측 측정 가이드 & 기준표 패널 접기
  const [isGuideCollapsed, setIsGuideCollapsed] = useState(false);

  // 여러 종목 한 화면 입력 모드
  const [isMultiItemMode, setIsMultiItemMode] = useState(false);
  const [multiItemNames, setMultiItemNames] = useState<string[]>([]);
  const [multiRecords, setMultiRecords] = useState<{ [studentId: string]: { [itemName: string]: { value?: string; height?: string; weight?: string } } }>({});
  const [multiSavedKeys, setMultiSavedKeys] = useState<Set<string>>(new Set());

  // 검색 다이얼로그 상태
  const [isSelectionDialogOpen, setIsSelectionDialogOpen] = useState(false);
  const [foundStudents, setFoundStudents] = useState<Student[]>([]);

  // 엑셀 템플릿 업로드
  const excelUploadRef = useRef<HTMLInputElement>(null);
  const [isExcelImporting, setIsExcelImporting] = useState(false);

  // 전출 PAPS 확인 요청 [입력하러 가기] (?student=통합학생ID): 그 학생 개별 입력창을 바로 연다
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || allStudents.length === 0 || typeof window === 'undefined') return;
    const target = new URLSearchParams(window.location.search).get('student');
    if (!target) return;
    const s = allStudents.find((x) => x.id === target || (x as any).peStudentId === target);
    if (!s) return;
    deepLinked.current = true;
    setSelectedGrade(String(s.grade || ''));
    setActiveTab('individual');
    setSelectedStudent(s);
  }, [allStudents]);

  // 초기값 자동 설정
  useEffect(() => {
    if (grades.length > 0 && !selectedGrade && !selectedGroupId) {
      setSelectedGrade(grades[0]);
    }
  }, [grades, selectedGrade, selectedGroupId]);

  // ── 측정 주간 ─────────────────────────────────────────────
  // 학교 설정의 측정 주간(이름·기간·종목)을 골라 그 주간의 종목만 입력하고 진행률도 그 주간 기준으로 본다
  const [measurementPeriods, setMeasurementPeriods] = useState<MeasurementPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const periodAutoSelected = useRef(false);

  useEffect(() => {
    getSchoolByName(school).then(s => {
      setMeasurementPeriods(s?.measurementPeriods || []);
    }).catch(console.error);
  }, [school]);

  const selectedPeriod = useMemo(
    () => measurementPeriods.find(p => p.id === selectedPeriodId) || null,
    [measurementPeriods, selectedPeriodId]
  );

  const parseYmd = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };

  // 주간을 고르면 측정일을 그 기간 안으로 맞춘다 (오늘이 기간 안이면 오늘, 아니면 시작일)
  const applyPeriod = (periodId: string) => {
    setSelectedPeriodId(periodId);
    const p = measurementPeriods.find(x => x.id === periodId);
    if (p?.startDate && p?.endDate) {
      const today = format(new Date(), 'yyyy-MM-dd');
      setBatchRecordDate(today >= p.startDate && today <= p.endDate ? new Date() : parseYmd(p.startDate));
    }
    setSavedIds(new Set());
    setMultiSavedKeys(new Set());
  };

  // 처음 한 번: 오늘이 포함된 주간 → 가장 가까운 예정 주간 → 가장 최근 주간 순으로 자동 선택
  useEffect(() => {
    if (periodAutoSelected.current || measurementPeriods.length === 0) return;
    periodAutoSelected.current = true;
    const today = format(new Date(), 'yyyy-MM-dd');
    const byStart = [...measurementPeriods].filter(p => p.startDate && p.endDate).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const current = byStart.find(p => p.startDate <= today && today <= p.endDate);
    const upcoming = byStart.find(p => p.startDate > today);
    const recent = [...byStart].reverse().find(p => p.endDate < today);
    const pick = current || upcoming || recent;
    if (pick) applyPeriod(pick.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measurementPeriods]);

  // 입력 가능한 종목: 주간을 골랐으면 그 주간 종목, 아니면 기존 목록(측정 주간 종목 우선)
  const inputItems = useMemo(() => {
    if (!selectedPeriod) return activeItems;
    const keys = new Set([...(selectedPeriod.items || []), ...(selectedPeriod.criteria?.itemNames || [])]);
    const list = allItems.filter(i => !i.isArchived && (keys.has(i.name) || keys.has(i.id)));
    // 같은 이름 종목이 여러 개 있으면 하나만
    const seen = new Set<string>();
    return list.filter(i => (seen.has(i.name) ? false : (seen.add(i.name), true)));
  }, [selectedPeriod, activeItems, allItems]);

  // 선택 종목이 현재 목록에 없으면 첫 종목으로, 여러 종목 선택도 목록 안의 것만 남긴다
  useEffect(() => {
    if (inputItems.length > 0 && !inputItems.some(i => i.name === batchRecordItem)) {
      setBatchRecordItem(inputItems[0].name);
    }
    setMultiItemNames(prev => {
      const allowed = prev.filter(n => inputItems.some(i => i.name === n));
      return allowed.length === prev.length ? prev : allowed;
    });
  }, [inputItems, batchRecordItem]);

  // 이 기록이 현재 진행률 기준(선택한 주간 또는 선택한 날짜)에 속하는지
  const isRecordInScope = (r: MeasurementRecord, dateStr: string) => {
    if (selectedPeriod) {
      if (r.periodId) return r.periodId === selectedPeriod.id;
      return r.date >= selectedPeriod.startDate && r.date <= selectedPeriod.endDate;
    }
    return r.date === dateStr;
  };

  const selectedItemForBatch = useMemo(() => {
    return allItems.find(i => i.name === batchRecordItem);
  }, [allItems, batchRecordItem]);

  const selectedItemForSingle = useMemo(() => {
    return allItems.find(i => i.name === selectedItemName);
  }, [allItems, selectedItemName]);

  // 해당 종목의 영상 URL (Firestore 등록값 우선, 없을 시 표준 PAPS 영상 Fallback)
  const currentVideoUrl = useMemo(() => {
    if (selectedItemForBatch?.videoUrl) return selectedItemForBatch.videoUrl;
    return PAPS_VIDEO_MAP[batchRecordItem] || null;
  }, [selectedItemForBatch, batchRecordItem]);

  // 대상 학생 필터링
  const studentsForBatch = useMemo(() => {
    if (selectedGroupId) {
      const group = allTeamGroups.find(g => g.id === selectedGroupId);
      if (group) {
        const memberIds = new Set(group.teams?.flatMap(t => t.memberIds || []) || []);
        return allStudents.filter(s => memberIds.has(s.id));
      }
      const club = sportsClubs.find(c => c.id === selectedGroupId);
      if (club) {
        const memberIds = new Set(club.memberIds || []);
        return allStudents.filter(s => memberIds.has(s.id));
      }
      return [];
    }

    if (!selectedGrade) return [];

    let filtered = allStudents.filter(s => String(s.grade) === String(selectedGrade));
    if (selectedClassNum === 'no-record') {
      const targetItems = isMultiItemMode
        ? multiItemNames
        : (batchRecordItem ? [batchRecordItem] : []);
      if (targetItems.length > 0) {
        filtered = filtered.filter(s =>
          targetItems.some(itemName => {
            const itemObj = allItems.find(i => i.name === itemName);
            const hasPrevRec = allRecords.some(
              r => r.studentId === s.id && (r.item === itemName || (itemObj && (r as any).itemId === itemObj.id))
            );
            return !hasPrevRec;
          })
        );
      }
    } else if (selectedClassNum !== 'all') {
      filtered = filtered.filter(s => String(s.classNum) === String(selectedClassNum));
    }

    return filtered.sort((a, b) => {
      const classDiff = (parseInt(a.classNum || '0') || 0) - (parseInt(b.classNum || '0') || 0);
      if (classDiff !== 0) return classDiff;
      return (parseInt(a.studentNum || '0') || 0) - (parseInt(b.studentNum || '0') || 0);
    });
  }, [allStudents, selectedGrade, selectedClassNum, selectedGroupId, allTeamGroups, sportsClubs, isMultiItemMode, multiItemNames, batchRecordItem, allRecords, allItems]);

  // 여러 종목 입력 대상 종목 (선택 순서가 아닌 종목 목록 순서로 표시)
  const multiItems = useMemo(() => {
    return inputItems.filter(i => multiItemNames.includes(i.name));
  }, [inputItems, multiItemNames]);

  const toggleMultiItemMode = (on: boolean) => {
    setIsMultiItemMode(on);
    if (on) {
      // 여러 종목 입력 화면에서는 가이드 & 기준표를 자동으로 접는다
      setIsGuideCollapsed(true);
      if (multiItemNames.length === 0) setMultiItemNames(selectedPeriod ? inputItems.map(i => i.name) : (batchRecordItem ? [batchRecordItem] : []));
    } else {
      setIsGuideCollapsed(false);
    }
  };

  const toggleMultiItemName = (name: string, checked: boolean) => {
    setMultiItemNames(prev => checked ? (prev.includes(name) ? prev : [...prev, name]) : prev.filter(n => n !== name));
  };

  const multiKey = (studentId: string, itemName: string) => `${studentId}::${itemName}`;

  const updateMultiCell = (studentId: string, itemName: string, patch: { value?: string; height?: string; weight?: string }) => {
    setMultiRecords(prev => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [itemName]: { ...(prev[studentId]?.[itemName] || {}), ...patch },
      },
    }));
  };

  // 종목별 이전 기록 (여러 종목 모드용)
  const getPreviousRecordForItem = (studentId: string, item: MeasurementItem) => {
    const list = allRecords.filter(r => r.studentId === studentId && (r.item === item.name || (r as any).itemId === item.id));
    if (list.length === 0) return null;
    return [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
  };

  // 같은 학생·종목·날짜 기록이 이미 있으면 그 문서를 덮어써서 중복 저장을 막는다
  const existingRecordId = (studentId: string, itemName: string, dateStr: string): { id?: string } => {
    const existing = allRecords.find(r => r.studentId === studentId && r.item === itemName && r.date === dateStr);
    return existing ? { id: existing.id } : {};
  };

  // 입력 칸 → 저장할 기록 (값이 없거나 숫자가 아니면 null)
  const buildMultiRecord = (studentId: string, item: MeasurementItem, dateStr: string) => {
    const cell = multiRecords[studentId]?.[item.name];
    if (!cell) return null;
    let value: number;
    let height: number | undefined;
    let weight: number | undefined;
    if (item.isCompound) {
      if (!cell.height || !cell.weight) return null;
      height = parseFloat(cell.height);
      weight = parseFloat(cell.weight);
      value = parseFloat(calculateBmi(cell.height, cell.weight));
    } else {
      if (!cell.value || cell.value.trim() === '') return null;
      value = parseFloat(cell.value);
    }
    if (isNaN(value)) return null;
    return {
      ...existingRecordId(studentId, item.name, dateStr),
      studentId,
      school,
      periodId: selectedPeriod?.id,
      item: item.name,
      date: dateStr,
      value,
      height,
      weight,
    };
  };

  // Firestore 일괄 쓰기 한도(500건)를 넘지 않도록 나눠 저장
  const saveRecordsInChunks = async (records: any[]) => {
    const saved: MeasurementRecord[] = [];
    for (let i = 0; i < records.length; i += 400) {
      saved.push(...await addOrUpdateRecords(records.slice(i, i + 400)));
    }
    return saved;
  };

  const handleMultiRowSave = async (studentId: string) => {
    if (!batchRecordDate) return;
    const dateStr = format(batchRecordDate, 'yyyy-MM-dd');
    const toSave = multiItems.map(item => buildMultiRecord(studentId, item, dateStr)).filter(Boolean) as any[];
    if (toSave.length === 0) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.1') });
      return;
    }
    setSavingId(studentId);
    try {
      const updated = await saveRecordsInChunks(toSave);
      onRecordUpdate(updated, 'update');
      setMultiSavedKeys(prev => {
        const next = new Set(prev);
        toSave.forEach(r => next.add(multiKey(studentId, r.item)));
        return next;
      });
      toast({ title: t('c.pe.RecordInput.2', { length: toSave.length }) });
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.document_form.10'), description: e.message });
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveMultiRecords = async () => {
    if (!batchRecordDate) return;
    if (multiItems.length === 0) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.3') });
      return;
    }
    const dateStr = format(batchRecordDate, 'yyyy-MM-dd');
    const toSave: any[] = [];
    studentsForBatch.forEach(s => {
      multiItems.forEach(item => {
        const rec = buildMultiRecord(s.id, item, dateStr);
        if (rec) toSave.push(rec);
      });
    });
    if (toSave.length === 0) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.4') });
      return;
    }
    setIsBatchSubmitting(true);
    try {
      const updated = await saveRecordsInChunks(toSave);
      onRecordUpdate(updated, 'update');
      setMultiSavedKeys(prev => {
        const next = new Set(prev);
        toSave.forEach(r => next.add(multiKey(r.studentId, r.item)));
        return next;
      });
      const studentCount = new Set(toSave.map(r => r.studentId)).size;
      toast({ title: t('c.pe.RecordInput.5', { studentCount, length: toSave.length }) });
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.6'), description: e.message });
    } finally {
      setIsBatchSubmitting(false);
    }
  };

  // 이전 기록 가져오기 헬퍼 (단순 조회용)
  const getPreviousRecord = (studentId: string, itemName: string) => {
    const studentRecords = allRecords.filter(r => r.studentId === studentId && (r.item === itemName || (r as any).itemId === selectedItemForBatch?.id));
    if (studentRecords.length === 0) return null;
    return studentRecords.sort((a, b) => b.date.localeCompare(a.date))[0];
  };

  // 선택한 측정 일자 문자열
  const selectedDateStr = useMemo(() => {
    return batchRecordDate ? format(batchRecordDate, 'yyyy-MM-dd') : '';
  }, [batchRecordDate]);

  // 금일(선택일) 측정 진행률 실시간 집계 로직 (이전 기록은 제외하고, 선택한 날짜에 입력/저장된 건만 집계)
  const { totalStudentsCount, measuredCount, unmeasuredCount, progressPercent } = useMemo(() => {
    const total = studentsForBatch.length;
    if (total === 0) return { totalStudentsCount: 0, measuredCount: 0, unmeasuredCount: 0, progressPercent: 0 };

    let measured = 0;

    // 여러 종목 모드: 선택한 종목을 모두 측정(입력·저장·해당 날짜 기록)한 학생 수
    if (isMultiItemMode) {
      if (multiItems.length === 0) return { totalStudentsCount: total, measuredCount: 0, unmeasuredCount: total, progressPercent: 0 };
      studentsForBatch.forEach(s => {
        const allDone = multiItems.every(item => {
          const cell = multiRecords[s.id]?.[item.name];
          const hasInput = item.isCompound ? Boolean(cell?.height && cell?.weight) : Boolean(cell?.value && cell.value.trim() !== '');
          return hasInput || multiSavedKeys.has(`${s.id}::${item.name}`) || allRecords.some(r =>
            r.studentId === s.id && (r.item === item.name || (r as any).itemId === item.id) && isRecordInScope(r, selectedDateStr)
          );
        });
        if (allDone) measured++;
      });
      return {
        totalStudentsCount: total,
        measuredCount: measured,
        unmeasuredCount: total - measured,
        progressPercent: Math.round((measured / total) * 100),
      };
    }

    studentsForBatch.forEach(s => {
      const currentInput = batchRecords[s.id];
      const isSavedNow = savedIds.has(s.id);
      const hasCurrentInput = Boolean(
        selectedItemForBatch?.isCompound
          ? currentInput?.height && currentInput?.weight
          : currentInput?.value && currentInput.value.trim() !== ''
      );

      // 선택한 특정 일자에 이미 DB에 등록된 기록이 있는지 확인
      const hasRecordOnSelectedDate = allRecords.some(r =>
        r.studentId === s.id &&
        (r.item === batchRecordItem || (r as any).itemId === selectedItemForBatch?.id) &&
        isRecordInScope(r, selectedDateStr)
      );

      if (isSavedNow || hasCurrentInput || hasRecordOnSelectedDate) {
        measured++;
      }
    });

    const percent = Math.round((measured / total) * 100);
    return {
      totalStudentsCount: total,
      measuredCount: measured,
      unmeasuredCount: total - measured,
      progressPercent: percent
    };
  }, [studentsForBatch, batchRecords, savedIds, batchRecordItem, selectedItemForBatch, allRecords, selectedDateStr, isMultiItemMode, multiItems, multiRecords, multiSavedKeys, selectedPeriod]);

  // 개별 저장
  const handleIndividualSave = async (studentId: string) => {
    if (!batchRecordItem || !batchRecordDate) return;
    const current = batchRecords[studentId];
    if (!current && !selectedItemForBatch?.isCompound) return;

    setSavingId(studentId);
    try {
      let val = 0;
      let heightVal: number | undefined;
      let weightVal: number | undefined;

      if (selectedItemForBatch?.isCompound) {
        const hv = parseFloat(current?.height || '');
        const wv = parseFloat(current?.weight || '');
        heightVal = isNaN(hv) ? undefined : hv;
        weightVal = isNaN(wv) ? undefined : wv;
        const bmi = calculateBmi(current?.height, current?.weight);
        val = parseFloat(bmi);
      } else {
        val = parseFloat(current?.value || '');
      }

      if (isNaN(val)) {
        toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('c.pe.RecordInput.7') });
        return;
      }

      const rec = await addOrUpdateRecord({
        ...existingRecordId(studentId, batchRecordItem, format(batchRecordDate, 'yyyy-MM-dd')),
        studentId,
        school,
        periodId: selectedPeriod?.id,
        item: batchRecordItem,
        date: format(batchRecordDate, 'yyyy-MM-dd'),
        value: val,
        height: heightVal,
        weight: weightVal,
      });

      onRecordUpdate([rec], 'update');
      setSavedIds(prev => new Set(prev).add(studentId));
      toast({ title: t('c.teacher.homeroom.EditHomeroomStudentDialog.13') });
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.document_form.10'), description: e.message });
    } finally {
      setSavingId(null);
    }
  };

  // 일괄 전체 저장
  const handleSaveBatchRecords = async () => {
    if (!batchRecordItem || !batchRecordDate) return;
    const dateStr = format(batchRecordDate, 'yyyy-MM-dd');

    const toSave: any[] = [];
    studentsForBatch.forEach(s => {
      const current = batchRecords[s.id];
      if (!current) return;

      if (selectedItemForBatch?.isCompound) {
        if (current.height && current.weight) {
          const h = parseFloat(current.height);
          const w = parseFloat(current.weight);
          const bmi = parseFloat(calculateBmi(current.height, current.weight));
          if (!isNaN(bmi)) {
            toSave.push({
              ...existingRecordId(s.id, batchRecordItem, dateStr),
              studentId: s.id,
              school,
              periodId: selectedPeriod?.id,
              item: batchRecordItem,
              date: dateStr,
              value: bmi,
              height: h,
              weight: w,
            });
          }
        }
      } else if (current.value) {
        const v = parseFloat(current.value);
        if (!isNaN(v)) {
          toSave.push({
            ...existingRecordId(s.id, batchRecordItem, dateStr),
            studentId: s.id,
            school,
            periodId: selectedPeriod?.id,
            item: batchRecordItem,
            date: dateStr,
            value: v,
          });
        }
      }
    });

    if (toSave.length === 0) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.4') });
      return;
    }

    setIsBatchSubmitting(true);
    try {
      const updated = await addOrUpdateRecords(toSave);
      onRecordUpdate(updated, 'update');
      setSavedIds(new Set(toSave.map(r => r.studentId)));
      toast({ title: t('c.pe.RecordInput.8', { length: toSave.length }) });
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.6'), description: e.message });
    } finally {
      setIsBatchSubmitting(false);
    }
  };

  // 템플릿 다운로드
  const handleDownloadTemplate = () => {
    if (studentsForBatch.length === 0) {
      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t('c.pe.RecordInput.9') });
      return;
    }
    if (isMultiItemMode) {
      if (multiItems.length === 0) {
        toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t('c.pe.RecordInput.3') });
        return;
      }
      const multiTemplate = studentsForBatch.map(s => {
        const row: Record<string, any> = { '학년': s.grade, '반': s.classNum, '번호': s.studentNum, '이름': s.name };
        multiItems.forEach(item => {
          if (item.isCompound) {
            row['키(cm)'] = '';
            row['몸무게(kg)'] = '';
          } else {
            row[item.unit ? `${item.name}(${item.unit})` : item.name] = '';
          }
        });
        row['비고'] = '';
        return row;
      });
      const multiFilename = `${selectedGrade ? `${selectedGrade}학년_${selectedClassNum}반` : '그룹'}_여러종목_입력템플릿`;
      exportToExcel(multiFilename, multiTemplate);
      toast({ title: t('c.pe.RecordInput.12') });
      return;
    }
    if (!batchRecordItem) {
      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t('c.pe.RecordInput.13') });
      return;
    }

    const templateData = studentsForBatch.map(s => ({
      '학년': s.grade,
      '반': s.classNum,
      '번호': s.studentNum,
      '이름': s.name,
      ...(selectedItemForBatch?.isCompound
        ? { [HEIGHT_HEADER]: '', [WEIGHT_HEADER]: '' }
        : { [batchRecordItem]: '' }),
      '비고': ''
    }));

    const filename = `${selectedGrade ? `${selectedGrade}학년_${selectedClassNum}반` : '그룹'}_${batchRecordItem}_입력템플릿`;
    exportToExcel(filename, templateData);
    toast({ title: t('c.pe.RecordInput.12') });
  };

  // 엑셀 업로드: 학년·반·번호·이름이 모두 일치하는 학생의 입력란만 채운다 (저장은 [전체 저장]으로)
  const openExcelUpload = () => {
    if (studentsForBatch.length === 0) {
      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t('c.pe.RecordInput.9') });
      return;
    }
    if (isMultiItemMode ? multiItems.length === 0 : !batchRecordItem) {
      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t(isMultiItemMode ? 'c.pe.RecordInput.3' : 'c.pe.RecordInput.13') });
      return;
    }
    excelUploadRef.current?.click();
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetItems = isMultiItemMode
      ? multiItems
      : [{ name: batchRecordItem, unit: undefined, isCompound: selectedItemForBatch?.isCompound }];
    setIsExcelImporting(true);
    try {
      const result = await importRecordExcel(file, studentsForBatch, targetItems as any);
      if (result.filledCount === 0) {
        toast({
          variant: 'destructive',
          title: t('c.pe.RecordInput.uploadEmpty'),
          description: [
            t('c.pe.RecordInput.uploadEmptyDesc'),
            result.missingColumns.length > 0 ? t('c.pe.RecordInput.uploadMissingCols', { names: result.missingColumns.join(', ') }) : '',
          ].filter(Boolean).join(' '),
        });
        return;
      }
      const filledIds = new Set([...Object.keys(result.single), ...Object.keys(result.multi)]);
      if (isMultiItemMode) {
        setMultiRecords(prev => {
          const next = { ...prev };
          Object.entries(result.multi).forEach(([sid, cells]) => {
            next[sid] = { ...(next[sid] || {}) };
            Object.entries(cells).forEach(([itemName, cell]) => {
              next[sid][itemName] = { ...(next[sid][itemName] || {}), ...cell };
            });
          });
          return next;
        });
        setMultiSavedKeys(prev => new Set([...prev].filter(k => !filledIds.has(k.split('::')[0]))));
      } else {
        setBatchRecords(prev => {
          const next = { ...prev };
          Object.entries(result.single).forEach(([sid, cell]) => {
            next[sid] = { ...(next[sid] || {}), ...cell };
          });
          return next;
        });
        setSavedIds(prev => new Set([...prev].filter(id => !filledIds.has(id))));
      }
      toast({
        title: t('c.pe.RecordInput.uploadDone', { count: result.filledCount }),
        description: [
          result.unmatchedRows > 0 ? t('c.pe.RecordInput.uploadUnmatched', { count: result.unmatchedRows }) : '',
          result.missingColumns.length > 0 ? t('c.pe.RecordInput.uploadMissingCols', { names: result.missingColumns.join(', ') }) : '',
        ].filter(Boolean).join(' ') || undefined,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: t('c.pe.RecordInput.uploadFailed'), description: err?.message });
    } finally {
      setIsExcelImporting(false);
    }
  };

  const renderExcelUploadButton = (compact: boolean) => (
    <Button
      variant="outline"
      size="sm"
      onClick={openExcelUpload}
      disabled={studentsForBatch.length === 0 || isExcelImporting}
      title={t('c.pe.RecordInput.uploadTitle')}
      aria-label={t('c.pe.RecordInput.uploadTitle')}
      className={cn(compact ? "h-7 w-7" : "h-8 w-8", "p-0 border-slate-300 shrink-0 flex items-center justify-center")}
    >
      {isExcelImporting
        ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-600" />
        : <Upload className="h-3.5 w-3.5 text-slate-600" />}
    </Button>
  );

  const getYouTubeEmbedUrl = (url?: string) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? `https://www.youtube.com/embed/${match[2]}` : null;
  };

  // 등급 기준 범위 렌더링
  const renderGradeRanges = (gender: 'male' | 'female') => {
    const gradeToUse = selectedGrade || (studentsForBatch[0]?.grade || '5');
    const itemKey = batchRecordItem === '무릎 대고 팔굽혀펴기' ? '팔굽혀펴기' : batchRecordItem;
    const itemStandards = papsGradeStandards[gradeToUse]?.[itemKey];
    if (!itemStandards) {
      return (
        <td colSpan={5} className="text-center text-slate-400 py-3 text-xs">
          {t('c.pe.RecordInput.15')}
        </td>
      );
    }
    const ranges = itemStandards[gender];
    const unit = selectedItemForBatch?.unit || '';
    return [1, 2, 3, 4, 5].map(g => {
      const r = ranges.find(range => range.grade === g);
      if (!r) return <td key={g} className="text-center py-2 text-xs font-bold text-slate-400">-</td>;
      const text = r.max === Infinity
        ? `${r.min}${unit} ↑`
        : (r.min === -Infinity || r.min === 0)
        ? `${r.max}${unit} ↓`
        : `${r.min} ~ ${r.max}${unit}`;
      return (
        <td key={g} className="text-center py-2.5 px-1.5 text-xs sm:text-sm font-bold text-slate-800 break-keep">
          {text}
        </td>
      );
    });
  };

  // 측정 주간을 고른 경우 기간 밖 날짜는 달력에서 고를 수 없게 한다
  const isOutsidePeriod = (date: Date) => {
    if (!selectedPeriod?.startDate || !selectedPeriod?.endDate) return false;
    const ymd = format(date, 'yyyy-MM-dd');
    return ymd < selectedPeriod.startDate || ymd > selectedPeriod.endDate;
  };

  const periodRangeText = (p: MeasurementPeriod) =>
    p.startDate && p.endDate ? `${p.startDate.substring(5).replace('-', '/')}~${p.endDate.substring(5).replace('-', '/')}` : '';

  // 툴바 입력칸 공통: 글자 길이만큼만 차지
  const toolbarFieldClass = "w-auto h-8 px-2 gap-0 text-xs font-bold bg-slate-50 border-slate-300 shrink-0 justify-center [&>svg]:hidden";

  // 진행률이 무엇을 세는지 보여 주는 라벨 (날짜는 툴바에 이미 보이므로 주간이 없으면 종목만)
  const progressItemText = isMultiItemMode ? `${multiItems.length}개 종목` : (batchRecordItem || '종목');
  const progressLabel = selectedPeriod
    ? `${selectedPeriod.name} · ${progressItemText}`
    : progressItemText;
  const progressTitle = selectedPeriod
    ? `${selectedPeriod.name}(${selectedPeriod.startDate} ~ ${selectedPeriod.endDate}) 동안 ${isMultiItemMode ? `선택한 ${multiItems.length}개 종목을 모두` : `${batchRecordItem}을(를)`} 측정한 학생 수`
    : `${selectedDateStr}에 ${isMultiItemMode ? `선택한 ${multiItems.length}개 종목을 모두` : `${batchRecordItem}을(를)`} 측정한 학생 수 (측정 주간 미지정)`;

  // 측정 주간 선택
  const renderPeriodSelect = (compact: boolean) => (
    <Select value={selectedPeriodId || 'none'} onValueChange={v => applyPeriod(v === 'none' ? '' : v)}>
      <SelectTrigger
        className={cn(
          "font-bold border-emerald-200 bg-emerald-50/70 text-emerald-900 shrink-0 [&>svg]:hidden",
          compact ? "w-[64px] h-7 px-1 text-[11px]" : "w-auto max-w-[110px] h-8 px-2 gap-0 text-xs justify-center"
        )}
        title={selectedPeriod
          ? t('c.pe.RecordInput.20', { name: selectedPeriod.name, startDate: selectedPeriod.startDate, endDate: selectedPeriod.endDate })
          : t('c.pe.RecordInput.21')}
      >
        <span className="truncate whitespace-nowrap">
          {selectedPeriod ? selectedPeriod.name : t('c.pe.RecordInput.22')}
        </span>
      </SelectTrigger>
      <SelectContent>
        {measurementPeriods.map(p => (
          <SelectItem key={p.id} value={p.id} className="text-xs font-bold">
            {p.name} <span className="font-normal text-slate-500 ml-1">{periodRangeText(p)}</span>
          </SelectItem>
        ))}
        <SelectItem value="none" className="text-xs text-slate-600">{t('c.pe.RecordInput.23')}</SelectItem>
      </SelectContent>
    </Select>
  );

  // 종목 선택 영역: 단일 종목 Select 또는 여러 종목 체크 목록 + 모드 전환 버튼
  const renderItemPicker = (compact: boolean) => (
    <>
      {isMultiItemMode ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "font-bold text-indigo-950 bg-indigo-50/60 border-indigo-200 shrink-0 truncate",
                compact ? "w-[74px] h-7 px-1 text-[11px]" : "w-auto max-w-[140px] h-8 px-2 text-xs"
              )}
              title={t('c.pe.RecordInput.24')}
            >
              <ListChecks className="h-3.5 w-3.5 mr-1 shrink-0" />
              <span className="truncate">
                {multiItems.length === 0 ? t('c.pe.TournamentManagement.27') : compact ? t('c.teacher.homeroom.class_management.RecurringHomeworkDialog.23', { length: multiItems.length }) : `${multiItems.length}개 종목`}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="flex items-center justify-between px-1 pb-1.5 mb-1 border-b border-slate-200">
              <span className="text-xs font-black text-slate-800">{t('c.pe.RecordInput.24')}</span>
              <div className="flex gap-1">
                <button type="button" className="text-[10px] font-bold text-indigo-600 hover:underline" onClick={() => setMultiItemNames(inputItems.map(i => i.name))}>{t('teacher_page.all_buses')}</button>
                <span className="text-[10px] text-slate-300">|</span>
                <button type="button" className="text-[10px] font-bold text-slate-500 hover:underline" onClick={() => setMultiItemNames([])}>{t('c.teacher.homeroom.BusUnassignConfirmDialog.12')}</button>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-0.5">
              {inputItems.map(i => {
                const checked = multiItemNames.includes(i.name);
                return (
                  <label key={i.id} className="flex items-center gap-2 px-1.5 py-1.5 rounded hover:bg-slate-100 cursor-pointer text-xs font-bold text-slate-700">
                    <Checkbox checked={checked} onCheckedChange={v => toggleMultiItemName(i.name, !!v)} />
                    <span className="truncate flex-1">{i.name}</span>
                    {i.unit && <span className="text-[10px] font-medium text-slate-400">{i.unit}</span>}
                  </label>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        <Select value={batchRecordItem} onValueChange={setBatchRecordItem}>
          <SelectTrigger className={cn(
            "font-bold text-indigo-950 bg-indigo-50/60 border-indigo-200 shrink-0 [&>svg]:hidden",
            compact ? "w-[74px] h-7 px-1 text-[11px]" : "w-auto max-w-[150px] h-8 px-2 gap-0 text-xs justify-center"
          )} title={batchRecordItem || t('c.pe.TournamentManagement.27')}>
            <span className={cn("truncate font-bold whitespace-nowrap", compact && "block w-full text-center")}>
              {compact
                ? (batchRecordItem ? (batchRecordItem.length > 5 ? batchRecordItem.slice(0, 5) : batchRecordItem) : "종목")
                : (batchRecordItem || t('c.pe.TournamentManagement.27'))}
            </span>
          </SelectTrigger>
          <SelectContent>
            {inputItems.map(i => <SelectItem key={i.id} value={i.name} className="text-xs font-bold">{i.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}

      {/* 한 종목 ↔ 여러 종목 입력 전환 */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => toggleMultiItemMode(!isMultiItemMode)}
        title={isMultiItemMode ? t('c.pe.RecordInput.25') : t('c.pe.RecordInput.26')}
        aria-label={t('c.pe.RecordInput.27')}
        className={cn(
          "shrink-0 flex items-center justify-center font-bold",
          compact ? "h-7 px-1.5 text-[11px]" : "h-8 w-8 p-0 text-xs",
          isMultiItemMode ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 hover:text-white" : "border-slate-300 text-slate-700"
        )}
      >
        {compact ? <span className="whitespace-nowrap">{t('c.pe.RecordInput.28')}</span> : <Layers className="h-3.5 w-3.5" />}
      </Button>
    </>
  );

  return (
    <div className="w-full h-full flex flex-col flex-1 min-h-0 space-y-1 sm:space-y-1.5 overflow-hidden">
      {/* 1. 상단 컨트롤 바 (필터, 날짜, 종목, 전체 저장, 진행률 요약 - 직선 접기 지원) */}
      {isToolbarCollapsed ? (
        /* 접힘 상태: 얇은 직선 구분선 + 우측 아래 살짝 돌출된 수직 4mm 역세모(▼) 탭 */
        <div className="relative w-full pt-1 pb-1.5 group shrink-0 z-20 bg-background/80 backdrop-blur-xs">
          <div className="h-[1.5px] w-full bg-slate-200 group-hover:bg-indigo-300 transition-colors rounded-full" />
          <button
            type="button"
            onClick={() => setIsToolbarCollapsed(false)}
            title={t('c.pe.RecordInput.29')}
            className="absolute top-[3px] right-16 w-7 h-4 bg-white border border-slate-300 border-t-0 rounded-b-md shadow-2xs flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 hover:border-indigo-400 transition-all cursor-pointer z-10"
          >
            <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
      ) : (
        /* 펼침 상태: 전체 컨트롤 바 (데스크톱 1줄 통합, 모바일 2줄 컴팩트 격리) */
        <div className="bg-white p-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border border-slate-200 shadow-2xs transition-all shrink-0 z-20">
          {/* =========================================================================
              [데스크톱 뷰 (sm:flex)]: 탭 + 필터 컨트롤 + 진행률 요약 + 접기 1줄 완전 통합
             ========================================================================= */}
          <div className="hidden sm:flex items-center gap-1 w-full flex-nowrap">
            {/* 모드 탭 스위처 (짧은 라벨) */}
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('batch')}
                title={t('c.pe.RecordInput.31')}
                className={cn(
                  "px-2 py-1 text-xs font-bold rounded-md transition-all whitespace-nowrap",
                  activeTab === 'batch' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {t('c.pe.RecordInput.30')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('individual')}
                title={t('c.pe.RecordInput.33')}
                className={cn(
                  "px-2 py-1 text-xs font-bold rounded-md transition-all whitespace-nowrap",
                  activeTab === 'individual' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {t('c.pe.RecordInput.32')}
              </button>
            </div>

            {/* 학급/팀별 모드: 각 칸은 글자 길이만큼만 차지 */}
            {activeTab === 'batch' && (
              <>
                {/* 측정 주간 */}
                {renderPeriodSelect(false)}

                {/* 학년 */}
                <Select value={selectedGrade} onValueChange={v => { setSelectedGrade(v); setSelectedClassNum('all'); setSelectedGroupId(''); }}>
                  <SelectTrigger className={toolbarFieldClass} title={t('student.grade')}>
                    <span className="whitespace-nowrap">{selectedGrade ? t('c.pe.RecordInput.34', { selectedGrade }) : t('student.grade')}</span>
                  </SelectTrigger>
                  <SelectContent>{grades.map(g => <SelectItem key={g} value={g} className="text-xs font-bold">{t('p.field_trip_registry.10', { g })}</SelectItem>)}</SelectContent>
                </Select>

                {/* 반 */}
                <Select value={selectedClassNum} onValueChange={setSelectedClassNum} disabled={!selectedGrade}>
                  <SelectTrigger className={toolbarFieldClass} title={t('student.class')}>
                    <span className="whitespace-nowrap">
                      {selectedClassNum === 'no-record'
                        ? t('c.teacher.homeroom.class_management.ReviewTabContent.4')
                        : selectedClassNum === 'all'
                          ? t('teacher_page.all_buses')
                          : (selectedClassNum ? t('c.pe.RecordInput.35', { selectedClassNum }) : t('student.class'))}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no-record" className="text-xs font-bold text-rose-600">{t('c.teacher.homeroom.class_management.ReviewTabContent.4')}</SelectItem>
                    <SelectItem value="all" className="text-xs font-bold">{t('teacher_page.all_buses')}</SelectItem>
                    {classNumsByGrade[selectedGrade]?.map(c => <SelectItem key={c} value={c} className="text-xs font-bold">{t('c.pe.AiIntelligenceCenterDialog.24', { c })}</SelectItem>)}
                  </SelectContent>
                </Select>

                {/* 그룹 */}
                <Select value={selectedGroupId} onValueChange={v => { setSelectedGroupId(v); setSelectedGrade(''); }}>
                  <SelectTrigger className={cn(toolbarFieldClass, "font-medium max-w-[90px]")} title={t('c.pe.RecordInput.36')}>
                    <span className="whitespace-nowrap truncate">
                      {selectedGroupId
                        ? (((allTeamGroups as any[]).concat(sportsClubs as any[]).find(g => g.id === selectedGroupId)?.description || (allTeamGroups as any[]).concat(sportsClubs as any[]).find(g => g.id === selectedGroupId)?.name)?.slice(0, 5) || t('ui.group'))
                        : t('ui.group')}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {allTeamGroups.concat(sportsClubs as any).map((g: any) => (
                      <SelectItem key={g.id} value={g.id} className="text-xs">{g.description || g.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* 측정일 */}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn(toolbarFieldClass, "font-medium")} title={t('c.pe.ClassAnalytics.31')}>
                      <span className="tabular-nums whitespace-nowrap text-slate-700">
                        {batchRecordDate ? format(batchRecordDate, "MM/dd") : t('c.pe.RecordBrowser.78')}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar mode="single" selected={batchRecordDate} onSelect={setBatchRecordDate} disabled={isOutsidePeriod} defaultMonth={batchRecordDate} initialFocus />
                  </PopoverContent>
                </Popover>

                {/* 종목 + 여러 종목 전환 */}
                {renderItemPicker(false)}

                {/* 엑셀 서식 */}
                <Button variant="outline" size="sm" onClick={handleDownloadTemplate} disabled={studentsForBatch.length === 0} title={t('c.pe.RecordInput.37')} className="h-8 w-8 p-0 border-slate-300 shrink-0 flex items-center justify-center">
                  <Download className="h-3.5 w-3.5 text-slate-600" />
                </Button>
                {renderExcelUploadButton(false)}
                <input ref={excelUploadRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleExcelUpload} />

                {/* 전체 저장 */}
                <Button
                  size="sm"
                  onClick={isMultiItemMode ? handleSaveMultiRecords : handleSaveBatchRecords}
                  disabled={isBatchSubmitting || studentsForBatch.length === 0}
                  title={t('c.pe.RecordInput.38')}
                  className="h-8 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold shrink-0 flex items-center justify-center shadow-2xs"
                >
                  {isBatchSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 mr-1" />
                  )}
                  <span className="text-xs whitespace-nowrap">{t('c.pe.RecordInput.38')}</span>
                </Button>
              </>
            )}

            {/* 우측: 진행률 요약(공간이 모자라면 라벨부터 줄어듦) + 접기 */}
            <div className="flex items-center gap-1 min-w-0 ml-auto">
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-xs whitespace-nowrap min-w-0" title={progressTitle}>
                <span className="text-slate-500 font-semibold truncate min-w-0 max-w-[200px]">{progressLabel}</span>
                <span className="text-indigo-600 font-extrabold shrink-0">{t('c.pe.RecordInput.39', { measuredCount, totalStudentsCount })}</span>
                <span className="font-bold text-slate-700 shrink-0">({progressPercent}%)</span>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsToolbarCollapsed(true)}
                className="h-8 w-7 p-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0 flex items-center justify-center"
                title={t('c.pe.RecordInput.40')}
              >
                <ChevronUp className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* =========================================================================
              [모바일 뷰 (sm:hidden)]: 2행 컴팩트 구조 (1행 탭+진행률, 2행 가로 스크롤)
             ========================================================================= */}
          <div className="sm:hidden flex flex-col gap-1.5">
            {/* 1행: 모드 스위치 탭 + 진행률 요약 */}
            <div className="flex items-center justify-between w-full gap-1.5 flex-nowrap">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('batch')}
                  className={cn(
                    "px-2 py-0.5 text-[11px] font-bold rounded-md transition-all shrink-0",
                    activeTab === 'batch' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {t('c.pe.RecordInput.41')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('individual')}
                  className={cn(
                    "px-2 py-0.5 text-[11px] font-bold rounded-md transition-all shrink-0",
                    activeTab === 'individual' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {t('c.pe.RecordInput.32')}
                </button>
              </div>

              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg text-[11px] min-w-0 whitespace-nowrap" title={progressTitle}>
                <span className="text-slate-500 font-semibold max-w-[110px] truncate">{progressLabel}</span>
                <span className="text-indigo-600 font-extrabold">{t('c.pe.RecordInput.42', { measuredCount, totalStudentsCount })}</span>
                <span className="font-bold text-slate-700">({progressPercent}%)</span>
              </div>
            </div>

            {/* 2행: 학년 / 반 / 그룹 / 날짜 / 종목 / 다운로드 / 전체저장 / 접기
                (숨은 좌우 스크롤 대신 줄바꿈: 마우스·터치 모두에서 모든 버튼이 보이도록) */}
            {activeTab === 'batch' ? (
              <div className="flex flex-wrap items-center gap-1 w-full py-0.5">
                {renderPeriodSelect(true)}

                <Select value={selectedGrade} onValueChange={v => { setSelectedGrade(v); setSelectedClassNum('all'); setSelectedGroupId(''); }}>
                  <SelectTrigger className="w-[44px] h-7 px-1 text-[11px] bg-slate-50 font-bold border-slate-300 shrink-0 [&_svg]:hidden">
                    <span className="truncate block w-full text-center font-bold">{selectedGrade ? t('c.pe.RecordInput.34', { selectedGrade }) : t('student.grade')}</span>
                  </SelectTrigger>
                  <SelectContent>{grades.map(g => <SelectItem key={g} value={g} className="text-xs font-bold">{t('p.field_trip_registry.10', { g })}</SelectItem>)}</SelectContent>
                </Select>

                <Select value={selectedClassNum} onValueChange={setSelectedClassNum} disabled={!selectedGrade}>
                  <SelectTrigger className={cn("h-7 px-1 text-[11px] bg-slate-50 font-bold border-slate-300 shrink-0 [&_svg]:hidden", selectedClassNum === 'no-record' ? "w-auto px-1.5 text-rose-600" : "w-[36px]")}>
                    <span className="truncate block w-full text-center font-bold">
                      {selectedClassNum === 'no-record'
                        ? t('c.teacher.homeroom.class_management.ReviewTabContent.4')
                        : selectedClassNum === 'all'
                          ? t('teacher_page.all_buses')
                          : (selectedClassNum ? t('c.pe.RecordInput.35', { selectedClassNum }) : t('student.class'))}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no-record" className="text-xs font-bold text-rose-600">{t('c.teacher.homeroom.class_management.ReviewTabContent.4')}</SelectItem>
                    <SelectItem value="all" className="text-xs font-bold">{t('teacher_page.all_buses')}</SelectItem>
                    {classNumsByGrade[selectedGrade]?.map(c => <SelectItem key={c} value={c} className="text-xs font-bold">{t('c.pe.AiIntelligenceCenterDialog.24', { c })}</SelectItem>)}
                  </SelectContent>
                </Select>

                <Select value={selectedGroupId} onValueChange={v => { setSelectedGroupId(v); setSelectedGrade(''); }}>
                  <SelectTrigger className="w-[48px] h-7 px-1 text-[11px] bg-slate-50 font-medium border-slate-300 shrink-0 [&_svg]:hidden truncate">
                    <span className="truncate block w-full text-center">
                      {selectedGroupId 
                        ? (((allTeamGroups as any[]).concat(sportsClubs as any[]).find(g => g.id === selectedGroupId)?.description || (allTeamGroups as any[]).concat(sportsClubs as any[]).find(g => g.id === selectedGroupId)?.name)?.slice(0, 4) || t('ui.group'))
                        : t('ui.group')}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {allTeamGroups.concat(sportsClubs as any).map((g: any) => (
                      <SelectItem key={g.id} value={g.id} className="text-xs">{g.description || g.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className="h-7 px-1 text-[11px] font-medium bg-slate-50 border-slate-300 shrink-0 inline-flex items-center justify-center w-[46px]"
                    >
                      <span className="tabular-nums whitespace-nowrap text-slate-700">
                        {batchRecordDate ? format(batchRecordDate, "MM/dd") : t('c.pe.RecordBrowser.78')}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar mode="single" selected={batchRecordDate} onSelect={setBatchRecordDate} disabled={isOutsidePeriod} defaultMonth={batchRecordDate} initialFocus />
                  </PopoverContent>
                </Popover>

                {renderItemPicker(true)}

                <Button variant="outline" size="sm" onClick={handleDownloadTemplate} disabled={studentsForBatch.length === 0} title={t('c.pe.RecordInput.43')} className="h-7 w-7 p-0 border-slate-300 shrink-0 flex items-center justify-center">
                  <Download className="h-3.5 w-3.5 text-slate-600" />
                </Button>
                {renderExcelUploadButton(true)}

                <Button
                  size="sm"
                  onClick={isMultiItemMode ? handleSaveMultiRecords : handleSaveBatchRecords}
                  disabled={isBatchSubmitting || studentsForBatch.length === 0}
                  title={t('c.pe.RecordInput.38')}
                  className="h-7 w-7 p-0 bg-indigo-600 hover:bg-indigo-700 text-white font-bold shrink-0 flex items-center justify-center shadow-2xs"
                >
                  {isBatchSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsToolbarCollapsed(true)}
                  className="h-7 w-6 p-0 text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0 flex items-center justify-center ml-auto"
                  title={t('c.pe.RecordInput.40')}
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 2. 대화면 그리드 레이아웃: 좌측 컴팩트 테이블 (약 42%) vs 우측 대형 패널 (약 58%) */}
      {activeTab === 'batch' ? (
        <div className={cn(
          "flex-1 min-h-0 grid grid-cols-1 gap-3.5 overflow-hidden",
          isGuideCollapsed ? "grid-rows-[minmax(0,1fr)_auto] lg:grid-rows-1 lg:grid-cols-[minmax(0,1fr)_36px]" : "lg:grid-cols-12"
        )}>
          {/* =========================================================================
              좌측 패널: 학생 정보 옆 빈 공간 절반 축소 + 상단 헤더 고정 (lg:col-span-5)
              가이드가 접히면 전체 폭 사용
             ========================================================================= */}
          <div className={cn(
            "bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col min-h-0",
            isGuideCollapsed ? "lg:col-span-1" : "lg:col-span-5"
          )}>
            <div className="flex-1 min-h-0 overflow-auto overscroll-contain scrollbar-thin transition-all">
              {isMultiItemMode ? (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr className="h-10">
                    <th className="sticky left-0 z-20 bg-slate-100 p-1 pl-2 min-w-[150px] w-[170px] whitespace-nowrap">{t('teacher_page.student_info_title')}</th>
                    {multiItems.map(item => (
                      <th key={item.id} className={cn("text-center p-1 whitespace-nowrap border-l border-slate-200", item.isCompound ? "min-w-[170px]" : "min-w-[100px]")}>
                        <div className="font-black text-slate-900 text-xs">{item.name}</div>
                        <div className="text-[10px] font-medium text-slate-500">
                          {item.isCompound ? t('c.pe.RecordInput.44') : (item.unit || '')}
                        </div>
                      </th>
                    ))}
                    <th className="w-14 text-center p-1 border-l border-slate-200">{t('save')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {multiItems.length > 0 && studentsForBatch.map((s, rowIdx) => {
                    const isMale = s.gender === '남';
                    const rowSaved = multiItems.every(item => multiSavedKeys.has(multiKey(s.id, item.name)));
                    // Enter 키로 같은 종목의 다음 학생 칸으로 이동
                    const focusNext = (e: React.KeyboardEvent<HTMLInputElement>, colKey: string) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault();
                      const next = document.querySelector<HTMLInputElement>(`[data-multi-cell="${rowIdx + 1}::${colKey}"]`);
                      next?.focus();
                      next?.select();
                    };
                    return (
                      <tr key={s.id} className={cn("hover:bg-slate-50/80 transition-colors h-14", rowSaved && "bg-emerald-50/50")}>
                        <td className={cn("sticky left-0 z-[5] p-1 pl-2", rowSaved ? "bg-emerald-50" : "bg-white")}>
                          <div className="flex items-center gap-2">
                            <Avatar className="w-9 h-9 rounded-lg shadow-2xs border border-slate-200 shrink-0">
                              <AvatarImage src={s.photoUrl} className="object-cover" />
                              <AvatarFallback className="text-xs font-black bg-slate-100 text-slate-700">{s.name ? s.name[0] : '학'}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="font-black text-xs sm:text-sm text-slate-900 leading-tight truncate">{s.name}</span>
                                <span className={cn("text-[9px] font-bold px-1 rounded-full shrink-0", isMale ? "bg-blue-100 text-blue-700" : "bg-rose-100 text-rose-700")}>
                                  {s.gender ? t(`ui.gender_short.${s.gender}`, { defaultValue: s.gender }) : t('p.admin.students.StudentDetailDialog.23')}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 font-medium leading-tight mt-0.5 truncate">{t('c.pe.RecordInput.46', { grade: s.grade, classNum: s.classNum, studentNum: s.studentNum })}</p>
                            </div>
                          </div>
                        </td>
                        {multiItems.map(item => {
                          const cell = multiRecords[s.id]?.[item.name] || {};
                          const prev = getPreviousRecordForItem(s.id, item);
                          const cellSaved = multiSavedKeys.has(multiKey(s.id, item.name));
                          const bmiStr = item.isCompound ? calculateBmi(cell.height, cell.weight) : '';
                          return (
                            <td key={item.id} className={cn("p-1 text-center border-l border-slate-100", cellSaved && "bg-emerald-50/70")}>
                              {item.isCompound ? (
                                <div className="flex items-center justify-center gap-1">
                                  <Input
                                    type="number"
                                    placeholder={t('c.pe.RecordBrowser.64')}
                                    value={cell.height || ''}
                                    data-multi-cell={`${rowIdx}::${item.name}::h`}
                                    onKeyDown={e => focusNext(e, `${item.name}::h`)}
                                    onChange={e => updateMultiCell(s.id, item.name, { height: e.target.value })}
                                    className="text-center h-7 w-[60px] text-xs px-1 font-bold bg-white"
                                  />
                                  <Input
                                    type="number"
                                    placeholder={t('c.pe.RecordInput.47')}
                                    value={cell.weight || ''}
                                    data-multi-cell={`${rowIdx}::${item.name}::w`}
                                    onKeyDown={e => focusNext(e, `${item.name}::w`)}
                                    onChange={e => updateMultiCell(s.id, item.name, { weight: e.target.value })}
                                    className="text-center h-7 w-[60px] text-xs px-1 font-bold bg-white"
                                  />
                                </div>
                              ) : (
                                <Input
                                  type="number"
                                  placeholder="0.0"
                                  value={cell.value || ''}
                                  data-multi-cell={`${rowIdx}::${item.name}`}
                                  onKeyDown={e => focusNext(e, item.name)}
                                  onChange={e => updateMultiCell(s.id, item.name, { value: e.target.value })}
                                  className="text-center w-[76px] mx-auto h-7 text-xs px-1 font-bold bg-white"
                                />
                              )}
                              <p className="text-[9px] text-slate-400 mt-0.5 leading-tight whitespace-nowrap">
                                {item.isCompound && bmiStr ? (
                                  <span className="font-bold text-indigo-600">BMI {bmiStr}</span>
                                ) : prev ? (
                                  <>{t('c.pe.RecordInput.48')}{' '} <span className="font-bold text-blue-600">{prev.value}{item.unit || ''}</span> · {prev.date ? prev.date.substring(5) : ''}</>
                                ) : t('c.pe.RecordInput.49')}
                              </p>
                            </td>
                          );
                        })}
                        <td className="p-1 text-center border-l border-slate-100">
                          <Button
                            variant={rowSaved ? "ghost" : "outline"}
                            size="sm"
                            onClick={() => handleMultiRowSave(s.id)}
                            disabled={savingId === s.id}
                            title={t('c.pe.RecordInput.50')}
                            className={cn(
                              "h-7 px-1.5 text-[11px] font-bold rounded-lg border-slate-200 shadow-2xs",
                              rowSaved && "text-emerald-600 bg-emerald-50 border-emerald-200"
                            )}
                          >
                            {savingId === s.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : rowSaved ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            <span className="ml-0.5 hidden sm:inline">{rowSaved ? t('teacher_page.bus_status_completed') : t('save')}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {(multiItems.length === 0 || !studentsForBatch.length) && (
                    <tr>
                      <td colSpan={multiItems.length + 2} className="h-28 text-center text-xs text-slate-400">
                        {!studentsForBatch.length
                          ? t('c.pe.RecordInput.51')
                          : t('c.pe.RecordInput.52')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              ) : (
              <table className="w-full text-xs text-left border-collapse">
                {/* 상단 테이블 헤더 고정 (sticky top-0) */}
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr className="h-9">
                    <th className="w-12 text-center p-1">{t('lost_and_found.photo')}</th>
                    <th className="p-1 pl-2 w-[115px] sm:w-[130px] whitespace-nowrap">{t('teacher_page.student_info_title')}</th>
                    <th className="w-16 text-center p-1 text-blue-700 whitespace-nowrap font-extrabold">{t('c.pe.RecordInput.53')}</th>
                    {selectedItemForBatch?.isCompound ? (
                      <>
                        <th className="w-14 text-center p-1">{t('c.pe.RecordInput.54')}</th>
                        <th className="w-14 text-center p-1">{t('c.pe.RecordBrowser.65')}</th>
                        <th className="w-12 text-center p-1">BMI</th>
                      </>
                    ) : (
                      <th className="w-20 text-center p-1 whitespace-nowrap">
                        {t('c.pe.RecordInput.55')}{selectedItemForBatch?.unit ? `(${selectedItemForBatch.unit})` : ''}
                      </th>
                    )}
                    <th className="w-12 text-center p-1">{t('save')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentsForBatch.map(s => {
                    const prev = getPreviousRecord(s.id, batchRecordItem);
                    const current = batchRecords[s.id] || {};
                    const isSaved = savedIds.has(s.id);
                    const isMale = s.gender === '남';

                    return (
                      <tr key={s.id} className={cn("hover:bg-slate-50/80 transition-colors h-14", isSaved && "bg-emerald-50/50")}>
                        {/* 1. 사진 */}
                        <td className="p-1 text-center">
                          <Avatar className="w-10 h-10 sm:w-11 sm:h-11 mx-auto rounded-lg shadow-2xs border border-slate-200">
                            <AvatarImage src={s.photoUrl} className="object-cover" />
                            <AvatarFallback className="text-xs font-black bg-slate-100 text-slate-700">
                              {s.name ? s.name[0] : '학'}
                            </AvatarFallback>
                          </Avatar>
                        </td>

                        {/* 2. 학생 정보: 가로 폭을 컴팩트하게 정렬 (이름 + 성별 뱃지 + 학년-반-번호) */}
                        <td className="p-1 pl-2 w-[115px] sm:w-[130px]">
                          <div className="flex items-center gap-1">
                            <span className="font-black text-xs sm:text-sm text-slate-900 leading-tight truncate">
                              {s.name}
                            </span>
                            <span className={cn(
                              "text-[9px] font-bold px-1 py-0.2 rounded-full shrink-0",
                              isMale ? "bg-blue-100 text-blue-700" : "bg-rose-100 text-rose-700"
                            )}>
                              {s.gender ? t(`ui.gender_short.${s.gender}`, { defaultValue: s.gender }) : t('p.admin.students.StudentDetailDialog.23')}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium leading-tight mt-0.5 truncate">
                            {t('c.pe.RecordInput.46', { grade: s.grade, classNum: s.classNum, studentNum: s.studentNum })}
                          </p>
                        </td>

                        {/* 3. 이전 기록 */}
                        <td className="p-1 text-center">
                          {prev ? (
                            <div>
                              <span className="font-black text-xs sm:text-sm text-blue-600">
                                {prev.value}{selectedItemForBatch?.unit || ''}
                              </span>
                              <p className="text-[9px] text-slate-400 font-mono">
                                {prev.date ? prev.date.substring(5) : ''}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-300 font-bold text-xs">-</span>
                          )}
                        </td>

                        {/* 4. 현재 기록 입력 */}
                        {selectedItemForBatch?.isCompound ? (
                          <>
                            <td className="p-1">
                              <Input
                                type="number"
                                placeholder={t('c.pe.RecordBrowser.64')}
                                value={current.height || ''}
                                onChange={e => setBatchRecords({ ...batchRecords, [s.id]: { ...current, height: e.target.value } })}
                                className="text-center h-7 text-xs px-1"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                type="number"
                                placeholder={t('c.pe.RecordInput.47')}
                                value={current.weight || ''}
                                onChange={e => setBatchRecords({ ...batchRecords, [s.id]: { ...current, weight: e.target.value } })}
                                className="text-center h-7 text-xs px-1"
                              />
                            </td>
                            <td className="p-1 text-center font-black text-indigo-600 text-xs">
                              {(() => {
                                const bmiStr = calculateBmi(current.height, current.weight);
                                if (!bmiStr) return '-';
                                const bmiVal = parseFloat(bmiStr);
                                const status = getBmiStatusText(s.grade, s.gender, bmiVal);
                                const grade = getBmiGrade(s.grade, s.gender, bmiVal);
                                return (
                                  <div className="flex flex-col items-center justify-center">
                                    <span className="font-black text-indigo-600 text-xs leading-tight">{bmiStr}</span>
                                    <span className={cn(
                                      "text-[10px] font-bold px-1 py-0.2 rounded mt-0.5 leading-tight",
                                      status === '정상' ? "bg-emerald-50 text-emerald-700" :
                                      status === '과체중' ? "bg-amber-50 text-amber-700" :
                                      status === '마름' ? "bg-sky-50 text-sky-700" :
                                      "bg-rose-50 text-rose-700"
                                    )}>
                                      {t('c.pe.RecordInput.56', { status, grade })}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                          </>
                        ) : (
                          <td className="p-1 text-center">
                            <Input
                              type="number"
                              placeholder="0.0"
                              value={current.value || ''}
                              onChange={e => setBatchRecords({ ...batchRecords, [s.id]: { ...current, value: e.target.value } })}
                              className="text-center w-full max-w-[70px] sm:max-w-[80px] mx-auto h-7 text-xs px-1 font-bold bg-white"
                            />
                          </td>
                        )}

                        {/* 5. 저장 액션 */}
                        <td className="p-1 text-center">
                          <Button
                            variant={isSaved ? "ghost" : "outline"}
                            size="sm"
                            onClick={() => handleIndividualSave(s.id)}
                            disabled={savingId === s.id}
                            className={cn(
                              "h-7 px-1.5 text-[11px] font-bold rounded-lg border-slate-200 shadow-2xs",
                              isSaved && "text-emerald-600 bg-emerald-50 border-emerald-200"
                            )}
                          >
                            {savingId === s.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : isSaved ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            <span className="ml-0.5 hidden sm:inline">{isSaved ? t('teacher_page.bus_status_completed') : t('save')}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {!studentsForBatch.length && (
                    <tr>
                      <td colSpan={6} className="h-28 text-center text-xs text-slate-400">
                        {t('c.pe.RecordInput.51')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              )}
            </div>
          </div>

          {/* =========================================================================
              우측 패널: 기준표 + 영상 (lg:col-span-7) — 오른쪽으로 접기/펼치기
             ========================================================================= */}
          {isGuideCollapsed ? (
            <button
              type="button"
              onClick={() => setIsGuideCollapsed(false)}
              title={t('c.pe.RecordInput.57')}
              className="flex lg:flex-col items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl lg:rounded-2xl shadow-2xs text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors py-1.5 lg:py-3"
            >
              <ChevronLeft className="w-4 h-4 shrink-0 hidden lg:block" />
              <ChevronUp className="w-4 h-4 shrink-0 lg:hidden" />
              <ClipboardList className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-[11px] font-black whitespace-nowrap lg:[writing-mode:vertical-rl] lg:tracking-widest">
                {t('c.pe.RecordInput.58')}
              </span>
            </button>
          ) : (
          <div className="lg:col-span-7 flex flex-col min-h-0 overflow-y-auto overscroll-contain scrollbar-thin space-y-2 pb-2">
            {/* 상단 뷰 스위처 바 */}
            <div className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2 min-w-0">
                <ClipboardList className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-black text-slate-900 truncate">
                  {batchRecordItem || '종목'} {' '}{t('c.pe.RecordInput.59', { v: selectedGrade || studentsForBatch[0]?.grade || '5' })}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
              {/* 여러 종목 모드에서는 가이드에 보일 종목을 고른다 */}
              {isMultiItemMode && multiItems.length > 0 && (
                <Select value={batchRecordItem} onValueChange={setBatchRecordItem}>
                  <SelectTrigger className="h-6 w-[110px] px-2 text-[11px] font-bold bg-slate-50 border-slate-200" title={t('c.pe.RecordInput.60')}>
                    <span className="truncate">{batchRecordItem || '종목'}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {multiItems.map(i => <SelectItem key={i.id} value={i.name} className="text-xs font-bold">{i.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}

              {/* 뷰 스위처 토글 버튼들 */}
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setRightPanelViewMode('all')}
                  className={cn(
                    "px-2 py-0.5 text-[11px] font-bold rounded-md transition-all",
                    rightPanelViewMode === 'all' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {t('c.pe.RecordInput.61')}
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelViewMode('standards')}
                  className={cn(
                    "px-2 py-0.5 text-[11px] font-bold rounded-md transition-all",
                    rightPanelViewMode === 'standards' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {t('c.pe.RecordInput.62')}
                </button>
                {currentVideoUrl && (
                  <button
                    type="button"
                    onClick={() => setRightPanelViewMode('video')}
                    className={cn(
                      "px-2 py-0.5 text-[11px] font-bold rounded-md transition-all",
                      rightPanelViewMode === 'video' ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                    )}
                  >
                    {t('c.pe.RecordInput.63')}
                  </button>
                )}
              </div>

              {/* 가이드 패널 오른쪽으로 접기 */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsGuideCollapsed(true)}
                title={t('c.pe.RecordInput.64')}
                className="h-6 w-6 p-0 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4 hidden lg:block" />
                <ChevronDown className="w-4 h-4 lg:hidden" />
              </Button>
              </div>
            </div>

            {/* PAPS 등급 기준표 + 측정 예시 영상 2열 그리드 */}
            <div className={cn(
              "grid gap-2.5",
              rightPanelViewMode === 'all' ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
            )}>
              {/* PAPS 등급 기준표 (글씨 대폭 확대 & 가로 스크롤 제거) */}
              {(rightPanelViewMode === 'all' || rightPanelViewMode === 'standards') && selectedItemForBatch?.isPaps && (
                <Card className="border border-slate-200 shadow-2xs bg-white rounded-2xl overflow-hidden flex flex-col justify-between">
                  <CardHeader className="px-3 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-row items-center justify-between">
                    <CardTitle className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-blue-600" />
                      {batchRecordItem === '체질량지수(BMI)' ? t('c.pe.RecordInput.65') : t('c.pe.RecordInput.66', { batchRecordItem, v: selectedGrade || studentsForBatch[0]?.grade || '5' })}
                    </CardTitle>

                    {batchRecordItem === '체질량지수(BMI)' && (
                      <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-lg text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setBmiStandardGenderTab('all')}
                          className={cn(
                            "px-1.5 py-0.5 rounded transition-colors",
                            bmiStandardGenderTab === 'all' ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                          )}
                        >
                          {t('teacher_page.all_buses')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBmiStandardGenderTab('male')}
                          className={cn(
                            "px-1.5 py-0.5 rounded transition-colors",
                            bmiStandardGenderTab === 'male' ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-blue-700"
                          )}
                        >
                          {t('c.teacher.homeroom.seating.StudentDetailModal.47')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBmiStandardGenderTab('female')}
                          className={cn(
                            "px-1.5 py-0.5 rounded transition-colors",
                            bmiStandardGenderTab === 'female' ? "bg-rose-600 text-white shadow-xs" : "text-slate-600 hover:text-rose-700"
                          )}
                        >
                          {t('c.teacher.homeroom.seating.StudentDetailModal.46')}
                        </button>
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="p-2.5 space-y-3">
                    {batchRecordItem === '체질량지수(BMI)' ? (
                      /* 체질량지수(BMI) 공식 기준표 (사진 1, 2 1:1 완벽 반영) */
                      <div className="space-y-3">
                        {/* 1. 남학생 BMI 평가 기준표 */}
                        {(bmiStandardGenderTab === 'all' || bmiStandardGenderTab === 'male') && (
                          <div className="rounded-xl border border-blue-100 bg-blue-50/20 p-2 space-y-1.5">
                            <div className="flex items-baseline justify-between">
                              <span className="text-xs font-black text-blue-900 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block" />
                                {t('c.pe.RecordInput.67')}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">{t('c.pe.RecordInput.68')}</span>
                            </div>
                            <p className="text-[11px] text-slate-600 font-medium leading-tight">
                              {t('c.pe.RecordInput.69')}
                            </p>
                            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                              <table className="w-full text-[11px] sm:text-xs border-collapse">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                                    <th className="p-1.5 text-center font-bold text-slate-800">{t('student.grade')}</th>
                                    <th className="p-1.5 text-center font-bold text-sky-700 bg-sky-50/50">{t('c.pe.RecordInput.70')}</th>
                                    <th className="p-1.5 text-center font-bold text-emerald-700 bg-emerald-50/50">{t('c.pe.RecordInput.71')}</th>
                                    <th className="p-1.5 text-center font-bold text-amber-700 bg-amber-50/50">{t('c.pe.RecordInput.72')}</th>
                                    <th className="p-1.5 text-center font-bold text-orange-700 bg-orange-50/50">{t('c.pe.RecordInput.73')}</th>
                                    <th className="p-1.5 text-center font-bold text-rose-700 bg-rose-50/50">{t('c.pe.RecordInput.74')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-center">
                                  {(['4', '5', '6'] as const).map(gr => {
                                    const isCurr = String(selectedGrade || studentsForBatch[0]?.grade) === gr;
                                    const row = BMI_EVALUATION_STANDARDS[gr].male;
                                    return (
                                      <tr key={gr} className={cn("hover:bg-slate-50/80 transition-colors", isCurr && "bg-blue-50/60 font-bold")}>
                                        <td className="p-1.5 font-black text-slate-900 bg-slate-50/40">
                                          {t('c.pe.RecordInput.75', { gr })} {isCurr && <span className="text-[10px] text-blue-600 ml-0.5">●</span>}
                                        </td>
                                        <td className="p-1.5 text-slate-700">{t('c.pe.RecordInput.76', { v: row.underweightMax.toFixed(1) })}</td>
                                        <td className="p-1.5 text-emerald-700 font-bold">{row.normalMin.toFixed(1)} ~ {row.normalMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-amber-700">{row.overweightMin.toFixed(1)} ~ {row.overweightMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-orange-700">{row.mildObeseMin.toFixed(1)} ~ {row.mildObeseMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-rose-700 font-semibold">{t('c.pe.RecordInput.77', { v: row.severeObeseMin.toFixed(1) })}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {/* 2. 여학생 BMI 평가 기준표 */}
                        {(bmiStandardGenderTab === 'all' || bmiStandardGenderTab === 'female') && (
                          <div className="rounded-xl border border-rose-100 bg-rose-50/20 p-2 space-y-1.5">
                            <div className="flex items-baseline justify-between">
                              <span className="text-xs font-black text-rose-900 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 inline-block" />
                                {t('c.pe.RecordInput.78')}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">{t('c.pe.RecordInput.68')}</span>
                            </div>
                            <p className="text-[11px] text-slate-600 font-medium leading-tight">
                              {t('c.pe.RecordInput.79')}
                            </p>
                            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                              <table className="w-full text-[11px] sm:text-xs border-collapse">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                                    <th className="p-1.5 text-center font-bold text-slate-800">{t('student.grade')}</th>
                                    <th className="p-1.5 text-center font-bold text-sky-700 bg-sky-50/50">{t('c.pe.RecordInput.70')}</th>
                                    <th className="p-1.5 text-center font-bold text-emerald-700 bg-emerald-50/50">{t('c.pe.RecordInput.71')}</th>
                                    <th className="p-1.5 text-center font-bold text-amber-700 bg-amber-50/50">{t('c.pe.RecordInput.72')}</th>
                                    <th className="p-1.5 text-center font-bold text-orange-700 bg-orange-50/50">{t('c.pe.RecordInput.73')}</th>
                                    <th className="p-1.5 text-center font-bold text-rose-700 bg-rose-50/50">{t('c.pe.RecordInput.74')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-center">
                                  {(['4', '5', '6'] as const).map(gr => {
                                    const isCurr = String(selectedGrade || studentsForBatch[0]?.grade) === gr;
                                    const row = BMI_EVALUATION_STANDARDS[gr].female;
                                    return (
                                      <tr key={gr} className={cn("hover:bg-slate-50/80 transition-colors", isCurr && "bg-rose-50/60 font-bold")}>
                                        <td className="p-1.5 font-black text-slate-900 bg-slate-50/40">
                                          {t('c.pe.RecordInput.75', { gr })} {isCurr && <span className="text-[10px] text-rose-600 ml-0.5">●</span>}
                                        </td>
                                        <td className="p-1.5 text-slate-700">{t('c.pe.RecordInput.76', { v: row.underweightMax.toFixed(1) })}</td>
                                        <td className="p-1.5 text-emerald-700 font-bold">{row.normalMin.toFixed(1)} ~ {row.normalMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-amber-700">{row.overweightMin.toFixed(1)} ~ {row.overweightMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-orange-700">{row.mildObeseMin.toFixed(1)} ~ {row.mildObeseMax.toFixed(1)}</td>
                                        <td className="p-1.5 text-rose-700 font-semibold">{t('c.pe.RecordInput.77', { v: row.severeObeseMin.toFixed(1) })}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {/* 등급 판정 매핑 안내 바 */}
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-1.5 flex flex-wrap items-center justify-between text-[10px] gap-1 text-slate-600">
                          <span className="font-bold text-slate-800">{t('c.pe.RecordInput.80')}</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100/70 text-emerald-800 font-bold">{t('c.pe.RecordInput.81')}</span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-100/70 text-amber-800 font-bold">{t('c.pe.RecordInput.82')}</span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-100/70 text-sky-800 font-bold">{t('c.pe.RecordInput.83')}</span>
                          <span className="px-1.5 py-0.5 rounded bg-orange-100/70 text-orange-800 font-bold">{t('c.pe.RecordInput.84')}</span>
                          <span className="px-1.5 py-0.5 rounded bg-rose-100/70 text-rose-800 font-bold">{t('c.pe.RecordInput.85')}</span>
                        </div>
                      </div>
                    ) : (
                      /* 일반 종목 1~5등급 기준표 */
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 font-black border-b border-slate-200">
                            <th className="p-1.5 text-center w-12 text-xs font-bold">{t('student.gender')}</th>
                            <th className="p-1.5 text-center text-xs font-bold text-blue-700">1등급</th>
                            <th className="p-1.5 text-center text-xs font-bold text-cyan-700">2등급</th>
                            <th className="p-1.5 text-center text-xs font-bold text-emerald-700">3등급</th>
                            <th className="p-1.5 text-center text-xs font-bold text-amber-700">4등급</th>
                            <th className="p-1.5 text-center text-xs font-bold text-rose-700">5등급</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          <tr className="hover:bg-slate-50">
                            <td className="text-center font-black text-xs text-blue-700 py-2 bg-blue-50/50">{t('p.parents.bus.apply.21')}</td>
                            {renderGradeRanges('male')}
                          </tr>
                          <tr className="hover:bg-slate-50">
                            <td className="text-center font-black text-xs text-rose-700 py-2 bg-rose-50/50">{t('p.parents.bus.apply.22')}</td>
                            {renderGradeRanges('female')}
                          </tr>
                        </tbody>
                      </table>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* 측정 예시 영상 (16:9 대화면 - 공식 Fallback 및 외부 시청 지원) */}
              {(rightPanelViewMode === 'all' || rightPanelViewMode === 'video') && (
                <Card className="border border-slate-200 shadow-2xs bg-white rounded-2xl overflow-hidden flex flex-col">
                  <CardHeader className="px-3 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between flex-row">
                    <CardTitle className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Youtube className="w-3.5 h-3.5 text-red-600" />
                      {t('c.pe.RecordInput.86', { batchRecordItem })}
                    </CardTitle>

                    {currentVideoUrl && (
                      <a
                        href={currentVideoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100/80 px-1.5 py-0.5 rounded-md border border-red-200 transition-colors"
                      >
                        <span>{t('c.pe.RecordInput.87')}</span>
                        <Maximize2 className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </CardHeader>
                  <CardContent className="p-1.5 flex-1 flex items-center justify-center bg-black rounded-b-xl overflow-hidden">
                    {currentVideoUrl ? (
                      <div className="aspect-video w-full">
                        <iframe
                          width="100%"
                          height="100%"
                          src={getYouTubeEmbedUrl(currentVideoUrl)!}
                          title={t('c.pe.RecordInput.88', { batchRecordItem })}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="rounded-lg w-full h-full"
                        />
                      </div>
                    ) : (
                      <div className="h-40 flex flex-col items-center justify-center text-slate-400 text-xs space-y-1">
                        <Youtube className="w-8 h-8 text-slate-600" />
                        <p>{t('c.pe.RecordInput.89')}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
          )}
        </div>
      ) : (
        /* 개별 학생 상세 측정 모드 */
        <div className="w-full">
          <Card className="border border-slate-200 shadow-2xs bg-white rounded-2xl">
            <CardHeader className="p-4 border-b border-slate-100">
              <div className="flex gap-2 max-w-md">
                <Input
                  placeholder={t('admin.student_management.search.placeholder')}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const found = allStudents.filter(s => s.name.includes(searchTerm.trim()));
                      setFoundStudents(found);
                      setIsSelectionDialogOpen(true);
                    }
                  }}
                  className="h-8 text-xs"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    const found = allStudents.filter(s => s.name.includes(searchTerm.trim()));
                    setFoundStudents(found);
                    setIsSelectionDialogOpen(true);
                  }}
                  className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <Search className="mr-1 h-3.5 w-3.5" /> {' '}{t('p.parents.bus.student.student_page_content.1')}
                </Button>
              </div>
            </CardHeader>

            {selectedStudent ? (
              <CardContent className="p-4 space-y-4">
                <div className="flex items-center gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <Avatar className="w-12 h-12 border border-slate-200">
                    <AvatarImage src={selectedStudent.photoUrl} />
                    <AvatarFallback className="font-bold">{selectedStudent.name[0]}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-black text-base text-slate-900">{selectedStudent.name}</p>
                    <p className="text-xs text-slate-500 font-medium">{t('c.pe.RecordInput.90', { grade: selectedStudent.grade, classNum: selectedStudent.classNum, gender: selectedStudent.gender })}</p>
                  </div>
                  <Button variant="ghost" size="sm" className="ml-auto text-xs" onClick={() => setSelectedStudent(null)}>
                    <X className="h-3.5 w-3.5" /> {' '}{t('c.pe.RecordInput.91')}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start h-8 text-xs font-medium border-slate-300">
                        <CalendarIcon className="mr-2 h-3.5 w-3.5 text-slate-400" />
                        {recordDate ? format(recordDate, "yyyy-MM-dd") : t('c.pe.RecordBrowser.78')}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar mode="single" selected={recordDate} onSelect={setRecordDate} initialFocus />
                    </PopoverContent>
                  </Popover>

                  <Select value={selectedItemName} onValueChange={setSelectedItemName}>
                    <SelectTrigger className="h-8 text-xs font-bold border-slate-300">
                      <SelectValue placeholder={t('c.pe.TournamentManagement.27')} />
                    </SelectTrigger>
                    <SelectContent>
                      {activeItems.map(i => <SelectItem key={i.id} value={i.name} className="text-xs">{i.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {selectedItemForSingle?.isCompound ? (
                  <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-slate-700">{t('c.pe.RecordInput.92')}</Label>
                      <Input
                        type="number"
                        value={batchRecords[selectedStudent.id]?.height || ''}
                        onChange={e => setBatchRecords({ ...batchRecords, [selectedStudent.id]: { ...batchRecords[selectedStudent.id], height: e.target.value } })}
                        className="text-base h-9 bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-slate-700">{t('c.pe.RecordInput.93')}</Label>
                      <Input
                        type="number"
                        value={batchRecords[selectedStudent.id]?.weight || ''}
                        onChange={e => setBatchRecords({ ...batchRecords, [selectedStudent.id]: { ...batchRecords[selectedStudent.id], weight: e.target.value } })}
                        className="text-base h-9 bg-white"
                      />
                    </div>
                    <div className="col-span-2 text-center pt-1">
                      <span className="text-xs font-bold text-slate-500">{t('c.pe.RecordInput.94')}{' '} </span>
                      <span className="text-lg font-black text-indigo-600">{calculateBmi(batchRecords[selectedStudent.id]?.height, batchRecords[selectedStudent.id]?.weight)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs font-bold text-slate-700">{t('c.pe.RecordInput.95', { v: selectedItemForSingle?.unit || '' })}</Label>
                    <Input
                      type="number"
                      value={recordValue}
                      onChange={e => setRecordValue(e.target.value)}
                      className="text-xl py-3 font-black text-center h-12 bg-white"
                      placeholder="0.0"
                    />
                  </div>
                )}

                <Button
                  className="w-full py-4 text-base font-bold shadow-md bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={async () => {
                    if (!school || !selectedStudent || !selectedItemName || !recordDate) return;
                    setIsSubmitting(true);
                    try {
                      let val = selectedItemForSingle?.isCompound
                        ? parseFloat(calculateBmi(batchRecords[selectedStudent.id]?.height, batchRecords[selectedStudent.id]?.weight))
                        : parseFloat(recordValue);
                      if (isNaN(val)) throw new Error("Invalid value");

                      const rec = await addOrUpdateRecord({
                        ...existingRecordId(selectedStudent.id, selectedItemName, format(recordDate, 'yyyy-MM-dd')),
                        studentId: selectedStudent.id,
                        school,
                        item: selectedItemName,
                        date: format(recordDate, 'yyyy-MM-dd'),
                        value: val,
                        height: selectedItemForSingle?.isCompound ? (parseFloat(batchRecords[selectedStudent.id]?.height || '') || undefined) : undefined,
                        weight: selectedItemForSingle?.isCompound ? (parseFloat(batchRecords[selectedStudent.id]?.weight || '') || undefined) : undefined
                      });
                      onRecordUpdate([rec], 'update');
                      toast({ title: t('c.pe.RecordInput.97') });
                      setRecordValue('');
                    } catch (e) {
                      toast({ variant: 'destructive', title: t('c.document_form.10') });
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  disabled={isSubmitting || (!recordValue && !selectedItemForSingle?.isCompound)}
                >
                  {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                  {t('c.pe.RecordInput.96')}
                </Button>
              </CardContent>
            ) : (
              <CardContent className="text-center py-12 text-xs text-slate-400 border border-dashed rounded-xl m-4">
                {t('c.pe.RecordInput.98')}
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* 학생 검색 모달 */}
      <Dialog open={isSelectionDialogOpen} onOpenChange={setIsSelectionDialogOpen}>
        <DialogContent className="max-w-md p-5 rounded-2xl">
          <DialogHeader><DialogTitle className="text-base font-black">{t('select_student')}</DialogTitle></DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
            {foundStudents.map((s) => (
              <div key={s.id} className="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-50">
                <div className="flex items-center gap-2">
                  <Avatar className="w-8 h-8">
                    <AvatarImage src={s.photoUrl} />
                    <AvatarFallback className="font-bold text-xs">{s.name[0]}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-bold text-xs text-slate-900">{s.name}</p>
                    <p className="text-[10px] text-slate-500">{t('c.afterschool.teacher.WaitingManagement.19', { grade: s.grade, classNum: s.classNum, studentNum: s.studentNum })}</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectedStudent(s);
                    setIsSelectionDialogOpen(false);
                    setSearchTerm('');
                  }}
                  className="h-7 text-xs px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  {t('c.document_form.159')}
                </Button>
              </div>
            ))}
            {foundStudents.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-400">{t('c.teacher.homeroom.seating.reward.AccountListSubTab.13')}</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
