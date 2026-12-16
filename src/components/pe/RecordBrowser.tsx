
'use client';
import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { exportToExcel, exportToExcelBuffer, getQuizResultsBySchool, getQuizAssignments, deleteRecordsByDateAndItem, getSchoolByName } from '@/lib/services/peService';
import { createZipBlob } from '@/lib/utils/zip';
import type { Student, MeasurementItem, MeasurementRecord, QuizResult, QuizAssignment, SportsClub, MeasurementPeriod } from '@/lib/pe/types';
import { getPapsGrade, calculatePapsScore, getCustomItemGrade, getLevelEvaluationLabel } from '@/lib/pe/paps';
import { calculateRanks } from '@/lib/services/peService';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { FileDown, Calendar as CalendarIcon, BookOpen, Trash2, Loader2, CloudUpload, ExternalLink, HardDrive, CheckCircle2, Printer, Filter, ArrowUp, ArrowDown, RotateCcw, Search, Award, ChevronDown, Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { exportPeToGoogleDrive, type PeArchiveExportResult } from '@/lib/services/peDriveArchiveService';
import PapsReportPrintDialog from '@/components/pe/PapsReportPrintDialog';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import StudentRecordLookup from '@/components/pe/student-record-lookup/StudentRecordLookup';
import { useTranslation } from '@/hooks/use-translation';


interface RecordBrowserProps {
  allStudents: Student[];
  allItems: MeasurementItem[];
  allRecords: MeasurementRecord[];
  sportsClubs: SportsClub[];
}

type ViewType = 'grade' | 'score' | 'record';
type SortDescriptor = {
  column: string;
  direction: 'ascending' | 'descending';
};


const papsFactors: Record<string, string> = {
    '왕복오래달리기': '심폐지구력',
    '오래달리기': '심폐지구력',
    '윗몸 말아올리기': '근력/근지구력',
    '팔굽혀펴기': '근력/근지구력',
    '무릎 대고 팔굽혀펴기': '근력/근지구력',
    '악력': '근력/근지구력',
    '앉아윗몸앞으로굽히기': '유연성',
    '50m 달리기': '순발력',
    '제자리 멀리뛰기': '순발력',
    '체질량지수(BMI)': '체질량지수(BMI)',
};

const factorOrder = ['학년', '반', '번호', '이름', '성별', '심폐지구력', '유연성', '근력/근지구력', '순발력', '체질량지수(BMI)', '종합'];
const PAPS_BASE_COLUMNS = ['학년', '반', '번호', '이름', '성별'];
const PAPS_EXPORT_FACTOR_KEYS = ['심폐지구력', '유연성', '근력/근지구력', '순발력', '체질량지수(BMI)', '종합'];
const PAPS_CORE_FACTORS = ['심폐지구력', '유연성', '근력/근지구력', '순발력'] as const;

// 정렬 시 비어 있는 값('-', 'N/A' 등)은 방향과 관계없이 항상 맨 아래로 보낸다
const isEmptySortValue = (v: any) => v === null || v === undefined || v === '' || v === '-' || v === 'N/A';

// 숫자(또는 '3등급'처럼 숫자로 시작하는 값)는 숫자로, 나머지는 한글 사전순으로 비교
const compareMixedValues = (a: any, b: any) => {
  const numA = typeof a === 'number' ? a : parseFloat(String(a));
  const numB = typeof b === 'number' ? b : parseFloat(String(b));
  if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
  return String(a).localeCompare(String(b), 'ko');
};


export default function RecordBrowser({
  allStudents,
  allItems,
  allRecords,
  sportsClubs,
}: RecordBrowserProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { user } = useAuth(); const school = 'KISH';
  const systemYear = useSystemAcademicYear();

  const [activeTab, setActiveTab] = useState<'paps' | 'item' | 'student'>('paps');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [classNumFilter, setClassNumFilter] = useState('all');
  const [selectedClubId, setSelectedClubId] = useState('all');
  const [dateFilter, setDateFilter] = useState<Date | 'latest' | undefined>('latest');
  const [viewType, setViewType] = useState<ViewType>('grade');
  
  // 헤더 클릭 정렬(단일 기준). 같은 값끼리는 학년→반→번호→이름 순으로 정렬
  const [papsSort, setPapsSort] = useState<SortDescriptor[]>([
    { column: '학년', direction: 'ascending'}
  ]);
  const [isPapsExportDialogOpen, setIsPapsExportDialogOpen] = useState(false);
  const [selectedExportFactors, setSelectedExportFactors] = useState<string[]>(PAPS_EXPORT_FACTOR_KEYS);
  const [papsExportMode, setPapsExportMode] = useState<'single' | 'per-class-zip'>('single');


  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [multiGradeThreshold, setMultiGradeThreshold] = useState<'all' | '1' | '2' | '3'>('all');
  const [multiMinCount, setMultiMinCount] = useState<number>(2);
  const [multiSort, setMultiSort] = useState<SortDescriptor[]>([
    { column: 'grade', direction: 'ascending' },
    { column: 'classNum', direction: 'ascending' },
    { column: 'studentNum', direction: 'ascending' }
  ]);
  const [isItemSelectorOpen, setIsItemSelectorOpen] = useState(false);

  const isMultiItemMode = useMemo(() => {
    return selectedItems.length > 1 || (selectedItems.length === 1 && selectedItems[0].startsWith('factor:'));
  }, [selectedItems]);

  const selectedItem = useMemo(() => {
    if (selectedItems.length === 1 && !selectedItems[0].startsWith('factor:')) {
      return selectedItems[0];
    }
    return '';
  }, [selectedItems]);
  const [itemGradeFilter, setItemGradeFilter] = useState('all');
  const [itemClassNumFilter, setItemClassNumFilter] = useState('all');
  const [itemDateFilter, setItemDateFilter] = useState('latest');
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [itemSort, setItemSort] = useState<SortDescriptor[]>([
    { column: 'grade', direction: 'ascending' }
  ]);
  
  const [quizResults, setQuizResults] = useState<QuizResult[]>([]);
  const [quizAssignments, setQuizAssignments] = useState<QuizAssignment[]>([]);
  const [measurementPeriods, setMeasurementPeriods] = useState<MeasurementPeriod[]>([]);

  useEffect(() => {
    if (school) {
      getSchoolByName(school).then(s => {
        if (s?.measurementPeriods) {
          setMeasurementPeriods(s.measurementPeriods);
        }
      }).catch(console.error);
    }
  }, [school]);

  const isPeriodSelected = selectedItem.startsWith('period:');
  const currentPeriodId = isPeriodSelected ? selectedItem.replace('period:', '') : null;
  const currentPeriod = useMemo(() => {
    return currentPeriodId ? measurementPeriods.find(p => p.id === currentPeriodId) || null : null;
  }, [currentPeriodId, measurementPeriods]);
  const periodItems = useMemo(() => {
    return currentPeriod?.criteria?.itemNames || currentPeriod?.items || [];
  }, [currentPeriod]);

  // 엑셀 스타일 컬럼별 선택 필터 상태: { [columnKey]: string[] (선택된 값들) }
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [columnSearchTerm, setColumnSearchTerm] = useState<Record<string, string>>({});

  const clearAllFilters = () => {
    setColumnFilters({});
  };

  const isAnyFilterActive = useMemo(() => {
    return Object.values(columnFilters).some(arr => arr && arr.length > 0);
  }, [columnFilters]);

  // Google Drive 체육 결과 아카이빙 상태
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [archiveMode, setArchiveMode] = useState<'grade6-graduation' | 'all-paps'>('grade6-graduation');
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveResult, setArchiveResult] = useState<PeArchiveExportResult | null>(null);

  // PAPS 결과 통지표 인쇄 다이얼로그 상태
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);

  const handleExportToDrive = async () => {
    setIsArchiving(true);
    setArchiveResult(null);
    try {
      const res = await exportPeToGoogleDrive({
        mode: archiveMode,
        allStudents,
        allItems,
        allRecords,
        updaterEmail: user?.email || undefined
      });
      if (res.success) {
        setArchiveResult(res);
        toast({
          title: t('c.pe.RecordBrowser.7'),
          description: t('c.pe.RecordBrowser.8', { fileName: res.fileName })
        });
      } else {
        toast({
          variant: 'destructive',
          title: t('c.pe.RecordBrowser.9'),
          description: res.error || t('c.pe.RecordBrowser.10')
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.document_form.91'),
        description: err.message
      });
    } finally {
      setIsArchiving(false);
    }
  };

  // Filter for items that actually have at least one record — 이름 기준 중복 제거
  const itemsWithRecords = useMemo(() => {
    const recordedItemNames = new Set(allRecords.map(r => r.item));
    const seen = new Set<string>();
    return allItems
      .filter(item => recordedItemNames.has(item.name))
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter(item => {
        if (seen.has(item.name)) return false;
        seen.add(item.name);
        return true;
      });
  }, [allItems, allRecords]);

  // 선택된 종목의 측정 날짜 목록 (최신순)
  const itemDatesForSelected = useMemo(() => {
    if (!selectedItem || selectedItem === 'theory-exam') return [];
    const dates = new Set(allRecords.filter(r => r.item === selectedItem).map(r => r.date));
    return [...dates].sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
  }, [selectedItem, allRecords]);

  useEffect(() => {
    if (school && selectedItem === 'theory-exam') {
        Promise.all([
            getQuizResultsBySchool(school),
            getQuizAssignments(school)
        ]).then(([results, assignments]) => {
            setQuizResults(results);
            setQuizAssignments(assignments);
        });
    }
  }, [school, selectedItem]);


  const { grades, classNumsByGrade, availableDates } = useMemo(() => {
    const grades = [...new Set(allStudents.map((s) => s.grade))].sort((a,b) => parseInt(a) - parseInt(b));
    const classNumsByGrade: Record<string, string[]> = {};
    grades.forEach((grade) => {
      classNumsByGrade[grade] = [
        ...new Set(
          allStudents.filter((s) => s.grade === grade).map((s) => s.classNum)
        ),
      ].sort((a,b) => parseInt(a) - parseInt(b));
    });
    const dates = [...new Set(allRecords.map(r => r.date))].sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return { grades, classNumsByGrade, availableDates: dates };
  }, [allStudents, allRecords]);
  
  const selectedItemInfo = useMemo(() => allItems.find(i => i.name === selectedItem), [selectedItem, allItems]);

  const studentPapsTableData = useMemo(() => {
    let filteredStudents = allStudents;
    
    if (selectedClubId !== 'all') {
      const club = sportsClubs.find(c => c.id === selectedClubId);
      if (club) filteredStudents = filteredStudents.filter(s => club.memberIds.includes(s.id));
    } else if (gradeFilter !== 'all') {
      filteredStudents = filteredStudents.filter(s => s.grade === gradeFilter);
      if (classNumFilter !== 'all') {
        filteredStudents = filteredStudents.filter(s => s.classNum === classNumFilter);
      }
    }
    
    return filteredStudents.map(student => {
      const studentData: Record<string, any> = {
        '학년': student.grade,
        '반': student.classNum,
        '번호': student.studentNum,
        '이름': student.name,
        '성별': student.gender,
      };

      const studentRecords = allRecords.filter(r => r.studentId === student.id);
      let totalPapsScore = 0;
      let scoredFactorCount = 0;
      
      const papsFactorKeys = ['심폐지구력', '유연성', '근력/근지구력', '순발력', '체질량지수(BMI)'];

      papsFactorKeys.forEach(factor => {
        const factorItems = Object.keys(papsFactors).filter(key => papsFactors[key] === factor);
        let latestRecord: MeasurementRecord | undefined;
        let latestItem: MeasurementItem | undefined;
        
        for(const itemName of factorItems) {
            const item = allItems.find(i => i.name === itemName);
            if (!item) continue;

            const recordsForItem = studentRecords.filter(r => {
                if (r.item !== itemName) return false;
                if (dateFilter === 'latest') return true;
                return dateFilter && r.date === format(dateFilter, 'yyyy-MM-dd');
            });

            if (recordsForItem.length > 0) {
              const currentLatest = recordsForItem.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
              if (!latestRecord || new Date(currentLatest.date) > new Date(latestRecord.date)) {
                  latestRecord = currentLatest;
                  latestItem = item;
              }
            }
        }
        
        if (latestRecord && latestItem) {
            const grade = getPapsGrade(latestRecord.item, student, latestRecord.value);
            const score = calculatePapsScore(latestRecord.item, student, latestRecord.value);
            
            if(viewType === 'grade') {
                studentData[factor] = grade ? `${grade}등급` : 'N/A';
            } else if (viewType === 'score') {
                studentData[factor] = score !== null ? score : 'N/A';
            } else { // 'record'
                studentData[factor] = `${latestRecord.value}${latestItem.unit}`;
            }

            if (score !== null && factor !== '체질량지수(BMI)') {
                totalPapsScore += score;
                scoredFactorCount++;
            }
        } else {
            studentData[factor] = '-';
        }
      });
      
      let finalGrade = '-';
      let finalScore = 0;

      if (scoredFactorCount > 0) {
        finalScore = (totalPapsScore / (scoredFactorCount * 20)) * 100;
        
        if (finalScore >= 80) finalGrade = '1등급';
        else if (finalScore >= 60) finalGrade = '2등급';
        else if (finalScore >= 40) finalGrade = '3등급';
        else if (finalScore >= 20) finalGrade = '4등급';
        else finalGrade = '5등급';
      }

      if(viewType === 'grade') {
        studentData['종합'] = finalGrade;
      } else if (viewType === 'score') {
        studentData['종합'] = scoredFactorCount > 0 ? Math.round(finalScore) : 'N/A';
      } else { // 'record'
        studentData['종합'] = finalGrade;
      }
      
      return studentData;
    });
  }, [allStudents, allRecords, allItems, gradeFilter, classNumFilter, selectedClubId, sportsClubs, dateFilter, viewType]);

  const sortedPapsData = useMemo(() => {
    const primary = papsSort[0];
    const tiebreakers = ['학년', '반', '번호', '이름'];

    return [...studentPapsTableData].sort((a, b) => {
        if (primary) {
            const valA = a[primary.column];
            const valB = b[primary.column];
            const emptyA = isEmptySortValue(valA);
            const emptyB = isEmptySortValue(valB);
            if (emptyA !== emptyB) return emptyA ? 1 : -1;
            if (!emptyA && !emptyB) {
                const comparison = compareMixedValues(valA, valB);
                if (comparison !== 0) return primary.direction === 'ascending' ? comparison : -comparison;
            }
        }
        for (const column of tiebreakers) {
            if (primary?.column === column) continue;
            const comparison = compareMixedValues(a[column] ?? '', b[column] ?? '');
            if (comparison !== 0) return comparison;
        }
        return 0;
    });
  }, [studentPapsTableData, papsSort]);
  

  const getFactorDisplayLabel = (factorKey: string) => {
    if (factorKey === '종합') {
      return viewType === 'score' ? '종합점수' : '종합등급';
    }
    return factorKey;
  };

  const canSplitPapsByClass = selectedClubId === 'all' && classNumFilter === 'all';

  const handleOpenPapsExportDialog = () => {
    if (sortedPapsData.length === 0) {
      toast({
        variant: 'destructive',
        title: t('c.afterschool.teacher.AfterschoolBillingModal.29'),
        description: t('c.pe.RecordBrowser.19'),
      });
      return;
    }
    setSelectedExportFactors(PAPS_EXPORT_FACTOR_KEYS);
    setPapsExportMode('single');
    setIsPapsExportDialogOpen(true);
  };

  const handleToggleExportFactor = (factorKey: string) => {
    setSelectedExportFactors(prev =>
      prev.includes(factorKey)
        ? prev.filter(k => k !== factorKey)
        : [...prev, factorKey]
    );
  };

  const buildSelectedPapsExportData = () => {
    const activeFactors = PAPS_EXPORT_FACTOR_KEYS.filter(k => selectedExportFactors.includes(k));
    const headers = [...PAPS_BASE_COLUMNS, ...activeFactors.map(getFactorDisplayLabel)];
    const rows = sortedPapsData.map(row => {
      const filteredRow: Record<string, any> = {};
      PAPS_BASE_COLUMNS.forEach(col => {
        filteredRow[col] = row[col];
      });
      activeFactors.forEach(factor => {
        filteredRow[getFactorDisplayLabel(factor)] = row[factor];
      });
      return filteredRow;
    });
    return { headers, rows };
  };

  const handleConfirmPapsExcelDownload = () => {
    if (selectedExportFactors.length === 0) {
      toast({
        variant: 'destructive',
        title: t('c.pe.RecordBrowser.20'),
        description: t('c.pe.RecordBrowser.21'),
      });
      return;
    }

    const { rows } = buildSelectedPapsExportData();
    const yearPart = `${systemYear || new Date().getFullYear()}학년도`;
    const clubName = selectedClubId !== 'all'
      ? (sportsClubs.find(c => c.id === selectedClubId)?.name || t('c.pe.ClassAnalytics.7')).replace(/[\\/:*?"<>|]/g, '_')
      : null;

    if (canSplitPapsByClass && papsExportMode === 'per-class-zip') {
      const grouped = new Map<string, { grade: string; classNum: string; rows: Record<string, any>[] }>();
      rows.forEach((row) => {
        const g = String(row['학년'] ?? '').trim();
        const c = String(row['반'] ?? '').trim();
        if (!g || !c) return;
        const key = `${g}-${c}`;
        if (!grouped.has(key)) {
          grouped.set(key, { grade: g, classNum: c, rows: [] });
        }
        grouped.get(key)!.rows.push(row);
      });

      const sortedGroups = Array.from(grouped.values()).sort((a, b) => {
        const gDiff = (parseInt(a.grade, 10) || 0) - (parseInt(b.grade, 10) || 0);
        if (gDiff !== 0) return gDiff;
        return (parseInt(a.classNum, 10) || 0) - (parseInt(b.classNum, 10) || 0);
      });

      const zipEntries = sortedGroups.map((group) => ({
        name: `${yearPart}-${group.grade}학년-${group.classNum}반-PAPS.xlsx`,
        data: exportToExcelBuffer(group.rows),
      }));

      const zipBlob = createZipBlob(zipEntries);
      const zipUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = zipUrl;
      link.download = `${yearPart}-${gradeFilter === 'all' ? '전체학년' : `${gradeFilter}학년`}-학급별-PAPS.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(zipUrl), 1000);

      setIsPapsExportDialogOpen(false);
      toast({
        title: t('c.pe.RecordBrowser.26'),
        description: t('c.pe.RecordBrowser.27', { length: sortedGroups.length }),
      });
      return;
    }

    const fileName = clubName
      ? `${yearPart}-${clubName}-PAPS등급.xlsx`
      : `${yearPart}-${gradeFilter === 'all' ? '전체학년' : `${gradeFilter}학년`}-${classNumFilter === 'all' ? '전체반' : `${classNumFilter}반`}-PAPS등급.xlsx`;
    exportToExcel(fileName, rows);
    setIsPapsExportDialogOpen(false);
    toast({
      title: t('c.pe.RecordBrowser.31'),
      description: t('c.pe.RecordBrowser.32'),
    });
  };

  const handleConfirmPapsPrint = () => {
    if (selectedExportFactors.length === 0) {
      toast({
        variant: 'destructive',
        title: t('c.pe.RecordBrowser.20'),
        description: t('c.pe.RecordBrowser.21'),
      });
      return;
    }

    const { headers, rows } = buildSelectedPapsExportData();
    const escapeHtml = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const clubName = selectedClubId !== 'all'
      ? sportsClubs.find(c => c.id === selectedClubId)?.name || '클럽'
      : null;
    const scopeLabel = clubName
      ? `클럽: ${clubName}`
      : `${gradeFilter === 'all' ? '전체 학년' : `${gradeFilter}학년`} ${classNumFilter === 'all' ? '전체 반' : `${classNumFilter}반`}`;
    const dateLabel = dateFilter === 'latest'
      ? '최근 측정일 기준'
      : dateFilter
        ? format(dateFilter, 'yyyy-MM-dd')
        : '전체';
    const viewLabel = viewType === 'grade' ? '등급' : viewType === 'score' ? '점수' : '실제 기록';

    const headerHtml = headers
      .map(h => `<th>${escapeHtml(h)}</th>`)
      .join('');
    const bodyHtml = rows
      .map(row => {
        const cells = headers
          .map(h => `<td>${escapeHtml(row[h])}</td>`)
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');

    const printHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>PAPS 종합 결과</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; color: #111827; margin: 0; padding: 0; }
    .header { margin-bottom: 12px; border-bottom: 2px solid #1f2937; padding-bottom: 8px; }
    .title { font-size: 18px; font-weight: 700; margin: 0 0 4px 0; }
    .meta { font-size: 11px; color: #4b5563; margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #d1d5db; padding: 5px 6px; text-align: center; }
    th { background-color: #f3f4f6; font-weight: 700; }
    tr:nth-child(even) td { background-color: #f9fafb; }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">${escapeHtml(school ? `${school} ` : '')}PAPS 종합 결과</h1>
    <p class="meta">대상: ${escapeHtml(scopeLabel)} | 기준일: ${escapeHtml(dateLabel)} | 표시 형식: ${escapeHtml(viewLabel)} | 출력일: ${escapeHtml(format(new Date(), 'yyyy-MM-dd'))} | 총 ${rows.length}명</p>
  </div>
  <table>
    <thead><tr>${headerHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printHtml);
      doc.close();
      setIsPapsExportDialogOpen(false);
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1000);
      }, 150);
    }
  };

  const finalFactorOrder = useMemo(() => {
    const newOrder = [...factorOrder];
    const 종합Index = newOrder.indexOf('종합');
    if (종합Index !== -1) {
        newOrder[종합Index] = viewType === 'score' ? '종합점수' : '종합등급';
    }
    return newOrder;
  }, [viewType]);


  const studentItemTableData = useMemo(() => {
    if (!selectedItem || !school) return [];

    if (isPeriodSelected && currentPeriod) {
        let filteredStudents = allStudents;
        if (selectedClubId !== 'all') {
            const club = sportsClubs.find(c => c.id === selectedClubId);
            if (club) filteredStudents = filteredStudents.filter(s => club.memberIds.includes(s.id));
        } else if (itemGradeFilter !== 'all') {
            filteredStudents = filteredStudents.filter(s => s.grade === itemGradeFilter);
            if (itemClassNumFilter !== 'all') {
                filteredStudents = filteredStudents.filter(s => s.classNum === itemClassNumFilter);
            }
        }

        const highMin = currentPeriod.criteria?.highMin ?? 8;
        const midMin = currentPeriod.criteria?.midMin ?? 5;

        const rawList = filteredStudents.map(student => {
            const studentRecords = allRecords.filter(r => r.studentId === student.id);
            const itemScores: Record<string, number | null> = {};
            let latestDate: string | null = null;
            let hasAnyScore = false;
            let sumScore = 0;

            periodItems.forEach((itemName: string) => {
                const records = studentRecords.filter(r => r.item === itemName);
                if (records.length > 0) {
                    // 기간 내 기록 우선, 없으면 전체 최신 기록
                    const periodFiltered = records.filter(r => 
                      (!currentPeriod.startDate || r.date >= currentPeriod.startDate) &&
                      (!currentPeriod.endDate || r.date <= currentPeriod.endDate)
                    );
                    const pool = periodFiltered.length > 0 ? periodFiltered : records;
                    const sorted = [...pool].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                    const rec = sorted[0];
                    const numVal = typeof rec.value === 'number' ? rec.value : parseFloat(rec.value as any);
                    if (!isNaN(numVal)) {
                        itemScores[itemName] = numVal;
                        sumScore += numVal;
                        hasAnyScore = true;
                    } else {
                        itemScores[itemName] = null;
                    }
                    if (!latestDate || rec.date > latestDate) {
                        latestDate = rec.date;
                    }
                } else {
                    itemScores[itemName] = null;
                }
            });

            const totalScore = hasAnyScore ? sumScore : null;
            let evaluationResult = '-';
            if (totalScore !== null) {
                const levels = currentPeriod.criteria?.levels;
                if (levels && levels.length > 0) {
                    const thresholdLevels = levels
                        .slice(0, -1)
                        .filter(l => l.minScore !== undefined)
                        .sort((a, b) => (b.minScore ?? 0) - (a.minScore ?? 0));
                    const matched = thresholdLevels.find(l => totalScore >= (l.minScore ?? 0));
                    evaluationResult = matched ? matched.label : (levels[levels.length - 1]?.label || '-');
                } else if (totalScore >= highMin) {
                    evaluationResult = '잘함';
                } else if (totalScore >= midMin) {
                    evaluationResult = '보통';
                } else {
                    evaluationResult = '노력요함';
                }
            }

            return {
                ...student,
                latestDate: latestDate || '-',
                periodItemScores: itemScores,
                totalScore,
                evaluationResult,
                value: totalScore,
                recordGrade: null,
                quizTitle: null,
                score: null,
                passed: false,
            };
        });

        // 순위 계산 (총점이 있는 학생 대상 동점자 동일 순위)
        const scoredStudents = rawList
            .filter(s => s.totalScore !== null)
            .sort((a, b) => (b.totalScore as number) - (a.totalScore as number));

        const totalScored = scoredStudents.length;
        const rankMap = new Map<string, number>();
        let currentRank = 1;

        for (let i = 0; i < scoredStudents.length; i++) {
            if (i > 0 && scoredStudents[i].totalScore === scoredStudents[i - 1].totalScore) {
                rankMap.set(scoredStudents[i].id, rankMap.get(scoredStudents[i - 1].id)!);
            } else {
                currentRank = i + 1;
                rankMap.set(scoredStudents[i].id, currentRank);
            }
        }

        return rawList.map(s => ({
            ...s,
            rank: s.totalScore !== null ? rankMap.get(s.id) || null : null,
            totalRanked: totalScored,
        }));
    }

    if (selectedItem === 'theory-exam') {
        let filteredStudents = allStudents;
        if (selectedClubId !== 'all') {
            const club = sportsClubs.find(c => c.id === selectedClubId);
            if (club) filteredStudents = filteredStudents.filter(s => club.memberIds.includes(s.id));
        } else if (itemGradeFilter !== 'all') {
            filteredStudents = filteredStudents.filter(s => s.grade === itemGradeFilter);
            if (itemClassNumFilter !== 'all') {
                filteredStudents = filteredStudents.filter(s => s.classNum === itemClassNumFilter);
            }
        }

        return filteredStudents.flatMap(student => {
            const results = quizResults.filter(r => r.studentId === student.id);
            if (results.length === 0) {
                return [{
                    ...student,
                    quizTitle: '-',
                    score: '-',
                    recordGrade: null,
                    passed: false,
                    latestDate: '-',
                    rank: null,
                    value: null,
                    totalRanked: 0
                }];
            }
            return results.map(r => {
                const assignment = quizAssignments.find(a => a.id === r.assignmentId);
                return {
                    ...student,
                    quizTitle: assignment?.quizTitle || '알 수 없는 퀴즈',
                    score: `${r.score} / ${r.total}`,
                    recordGrade: null,
                    passed: r.passed,
                    latestDate: r.createdAt?.toDate ? format(r.createdAt.toDate(), 'yyyy-MM-dd') : '-',
                    rank: null,
                    value: null,
                    totalRanked: 0
                };
            });
        });
    }

    const itemInfo = allItems.find(i => i.name === selectedItem);
    if (!itemInfo) return [];

    let filteredStudents = allStudents;
    if (selectedClubId !== 'all') {
      const club = sportsClubs.find(c => c.id === selectedClubId);
      if (club) filteredStudents = filteredStudents.filter(s => club.memberIds.includes(s.id));
    } else if (itemGradeFilter !== 'all') {
      filteredStudents = filteredStudents.filter(s => s.grade === itemGradeFilter);
      if (itemClassNumFilter !== 'all') {
        filteredStudents = filteredStudents.filter(s => s.classNum === itemClassNumFilter);
      }
    }

    if (filteredStudents.length === 0) {
        return [];
    }

    const allRanks = calculateRanks(school, allItems, allRecords, allStudents, itemGradeFilter === 'all' ? undefined : itemGradeFilter);
    const itemRanks = allRanks[selectedItem] || [];

    return filteredStudents.map(student => {
      let records = allRecords.filter(r => r.studentId === student.id && r.item === selectedItem);
      
      if (itemDateFilter !== 'latest' && itemDateFilter !== 'all') {
        records = records.filter(r => r.date === itemDateFilter);
      }

      const latestRecord = records.length > 0
        ? (itemDateFilter === 'latest' 
           ? records.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
           : records[0])
        : null;
      
      const rankInfo = latestRecord ? itemRanks.find((r: any) => r.studentId === student.id && r.value === latestRecord.value) : null;
      
      let recordGrade: number | null = null;
      let recordGradeLabel: string | null = null;
      if (latestRecord) {
        if (itemInfo.isPaps) {
          recordGrade = getPapsGrade(itemInfo.name, student, latestRecord.value);
          recordGradeLabel = recordGrade ? `${recordGrade}등급` : null;
        } else {
          recordGrade = getCustomItemGrade(itemInfo, latestRecord.value);
          recordGradeLabel = itemInfo.recordType === 'level'
            ? getLevelEvaluationLabel(latestRecord.value)
            : (recordGrade ? `${recordGrade}등급` : null);
        }
      }

      return {
        ...student,
        latestDate: latestRecord?.date || null,
        value: latestRecord?.value,
        height: latestRecord?.height,
        weight: latestRecord?.weight,
        recordGrade,
        recordGradeLabel,
        rank: rankInfo ? rankInfo.rank : null,
        totalRanked: itemRanks.length,
        quizTitle: null,
        score: null,
        passed: null
      };
    });

  }, [school, selectedItem, itemGradeFilter, itemClassNumFilter, itemDateFilter, allStudents, allRecords, allItems, quizResults, quizAssignments, isPeriodSelected, currentPeriod, periodItems]);

  // 컬럼별 고유 값 목록 추출 함수 (엑셀 필터 팝오버용)
  const getDistinctColumnValues = (colKey: string): string[] => {
    const set = new Set<string>();
    studentItemTableData.forEach(student => {
      let rawVal = '';
      if (colKey === 'name') rawVal = student.name;
      else if (colKey === 'grade') rawVal = `${student.grade}학년`;
      else if (colKey === 'classNum') rawVal = `${student.classNum}반`;
      else if (colKey === 'studentNum') rawVal = `${student.studentNum}번`;
      else if (colKey === 'gender') rawVal = student.gender || '-';
      else if (colKey === 'latestDate') rawVal = (student as any).latestDate || '-';
      else if (colKey === 'totalScore') {
        const val = (student as any).totalScore;
        rawVal = val !== null && val !== undefined ? `${val}점` : '-';
      }
      else if (colKey === 'evaluationResult') rawVal = (student as any).evaluationResult || '-';
      else if (colKey === 'value') {
        rawVal = (student as any).value !== null && (student as any).value !== undefined
          ? `${(student as any).value}${selectedItemInfo?.unit || ''}`
          : '-';
      }
      else if (colKey === 'recordGrade') rawVal = (student as any).recordGradeLabel || ((student as any).recordGrade ? `${(student as any).recordGrade}등급` : '-');
      else if (colKey === 'rank') {
        rawVal = (student as any).rank ? `${(student as any).rank}/${(student as any).totalRanked}` : '-';
      }
      else if ((student as any).periodItemScores && (student as any).periodItemScores[colKey] !== undefined) {
        const score = (student as any).periodItemScores[colKey];
        rawVal = score !== null && score !== undefined ? `${score}개` : '-';
      }
      else if (colKey === 'height') rawVal = (student as any).height ? `${(student as any).height}cm` : '-';
      else if (colKey === 'weight') rawVal = (student as any).weight ? `${(student as any).weight}kg` : '-';
      else if (colKey === 'quizTitle') rawVal = (student as any).quizTitle || '-';
      else if (colKey === 'score') rawVal = (student as any).score || '-';
      else if (colKey === 'passed') rawVal = (student as any).passed !== undefined ? ((student as any).passed ? '통과' : '미통과') : '-';
      else rawVal = String((student as any)[colKey] ?? '-');

      set.add(rawVal);
    });

    return Array.from(set).sort((a, b) => {
      const numA = parseFloat(a);
      const numB = parseFloat(b);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.localeCompare(b);
    });
  };

  // 1단계: 엑셀 스타일 컬럼별 필터 적용
  const filteredItemData = useMemo(() => {
    if (!Object.keys(columnFilters).length) return studentItemTableData;

    return studentItemTableData.filter(student => {
      for (const [colKey, selectedValues] of Object.entries(columnFilters)) {
        if (!selectedValues || selectedValues.length === 0) continue;

        let rawVal = '';
        if (colKey === 'name') rawVal = student.name;
        else if (colKey === 'grade') rawVal = `${student.grade}학년`;
        else if (colKey === 'classNum') rawVal = `${student.classNum}반`;
        else if (colKey === 'studentNum') rawVal = `${student.studentNum}번`;
        else if (colKey === 'gender') rawVal = student.gender || '-';
        else if (colKey === 'latestDate') rawVal = (student as any).latestDate || '-';
        else if (colKey === 'totalScore') {
          const val = (student as any).totalScore;
          rawVal = val !== null && val !== undefined ? `${val}점` : '-';
        }
        else if (colKey === 'evaluationResult') rawVal = (student as any).evaluationResult || '-';
        else if (colKey === 'value') {
          rawVal = (student as any).value !== null && (student as any).value !== undefined
            ? `${(student as any).value}${selectedItemInfo?.unit || ''}`
            : '-';
        }
        else if (colKey === 'recordGrade') rawVal = (student as any).recordGradeLabel || ((student as any).recordGrade ? `${(student as any).recordGrade}등급` : '-');
        else if (colKey === 'rank') {
          rawVal = (student as any).rank ? `${(student as any).rank}/${(student as any).totalRanked}` : '-';
        }
        else if ((student as any).periodItemScores && (student as any).periodItemScores[colKey] !== undefined) {
          const score = (student as any).periodItemScores[colKey];
          rawVal = score !== null && score !== undefined ? `${score}개` : '-';
        }
        else if (colKey === 'height') rawVal = (student as any).height ? `${(student as any).height}cm` : '-';
        else if (colKey === 'weight') rawVal = (student as any).weight ? `${(student as any).weight}kg` : '-';
        else if (colKey === 'quizTitle') rawVal = (student as any).quizTitle || '-';
        else if (colKey === 'score') rawVal = (student as any).score || '-';
        else if (colKey === 'passed') rawVal = (student as any).passed !== undefined ? ((student as any).passed ? '통과' : '미통과') : '-';
        else rawVal = String((student as any)[colKey] ?? '-');

        if (!selectedValues.includes(rawVal)) {
          return false;
        }
      }
      return true;
    });
  }, [studentItemTableData, columnFilters, selectedItemInfo]);

  // 2단계: 다중 정렬 적용
  const sortedItemData = useMemo(() => {
      const primary = itemSort[0];
      const tiebreakers = ['grade', 'classNum', 'studentNum', 'name'];
      const isTimeItem = allItems.find(i => i.name === selectedItem)?.recordType === 'time';

      const getSortValue = (row: any, column: string) => {
        if (column === 'value') return row.value ?? row.score;
        if (row.periodItemScores && column in row.periodItemScores) return row.periodItemScores[column];
        if (column === 'passed') return row.passed === null || row.passed === undefined ? null : (row.passed ? '통과' : '미통과');
        return row[column];
      };

      return [...filteredItemData].sort((a,b) => {
        if (primary) {
            const { column, direction } = primary;
            const valA = getSortValue(a, column);
            const valB = getSortValue(b, column);
            const emptyA = isEmptySortValue(valA);
            const emptyB = isEmptySortValue(valB);
            if (emptyA !== emptyB) return emptyA ? 1 : -1;
            if (!emptyA && !emptyB) {
                let comparison = column === 'latestDate'
                    ? String(valA).localeCompare(String(valB))
                    : compareMixedValues(valA, valB);
                // 시간 기록 종목(달리기 등)은 기록 오름차순 = 느린 기록부터
                if (column === 'value' && isTimeItem) comparison = -comparison;
                if (comparison !== 0) return direction === 'ascending' ? comparison : -comparison;
            }
        }
        for (const column of tiebreakers) {
            if (primary?.column === column) continue;
            const comparison = compareMixedValues((a as any)[column] ?? '', (b as any)[column] ?? '');
            if (comparison !== 0) return comparison;
        }
        return 0;
      });
  }, [filteredItemData, itemSort, selectedItem, allItems]);

  const handleSetSort = (column: string, direction: 'ascending' | 'descending') => {
    setItemSort([{ column, direction }]);
  };

  const handleToggleColumnFilterValue = (colKey: string, val: string, allVals: string[]) => {
    const currentSelected = columnFilters[colKey] !== undefined 
      ? columnFilters[colKey] 
      : allVals; // 초기에는 전체 선택 상태

    const isChecked = currentSelected.includes(val);
    const nextSelected = isChecked
      ? currentSelected.filter(v => v !== val)
      : [...currentSelected, val];

    setColumnFilters(prev => ({
      ...prev,
      [colKey]: nextSelected
    }));
  };

  const handleSelectAllColumnFilter = (colKey: string, allVals: string[], selectAll: boolean) => {
    setColumnFilters(prev => ({
      ...prev,
      [colKey]: selectAll ? allVals : []
    }));
  };

  const clearColumnFilter = (colKey: string) => {
    setColumnFilters(prev => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  };


  const getMultiItemLabel = (itemKey: string) => {
    return itemKey.startsWith('factor:') ? itemKey.replace('factor:', '') : itemKey;
  };

  const multiItemTableData = useMemo(() => {
    if (!isMultiItemMode || !school || selectedItems.length === 0) return [];

    let filteredStudents = allStudents;
    if (selectedClubId !== 'all') {
      const club = sportsClubs.find(c => c.id === selectedClubId);
      if (club) filteredStudents = filteredStudents.filter(s => club.memberIds.includes(s.id));
    } else if (itemGradeFilter !== 'all') {
      filteredStudents = filteredStudents.filter(s => s.grade === itemGradeFilter);
      if (itemClassNumFilter !== 'all') {
        filteredStudents = filteredStudents.filter(s => s.classNum === itemClassNumFilter);
      }
    }

    const thresholdGrade = multiGradeThreshold === 'all' ? 2 : Number(multiGradeThreshold);
    const effectiveMin = Math.min(multiMinCount, selectedItems.length);

    return filteredStudents.map(student => {
      const studentRecords = allRecords.filter(r => r.studentId === student.id);
      const itemResults: Record<string, { valueText: string; grade: number | null; gradeLabel: string | null; numericValue: number | null }> = {};
      let qualifiedCount = 0;

      selectedItems.forEach(itemKey => {
        let matchedRecord: MeasurementRecord | undefined;
        let matchedItem: MeasurementItem | undefined;

        if (itemKey.startsWith('factor:')) {
          const factorName = itemKey.replace('factor:', '');
          const factorItemNames = Object.keys(papsFactors).filter(k => papsFactors[k] === factorName);
          for (const candidateName of factorItemNames) {
            const candidateInfo = allItems.find(i => i.name === candidateName);
            if (!candidateInfo) continue;
            const recs = studentRecords.filter(r => {
              if (r.item !== candidateName) return false;
              if (itemDateFilter === 'latest' || itemDateFilter === 'all') return true;
              return r.date === itemDateFilter;
            });
            if (recs.length > 0) {
              const latest = [...recs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
              if (!matchedRecord || new Date(latest.date).getTime() > new Date(matchedRecord.date).getTime()) {
                matchedRecord = latest;
                matchedItem = candidateInfo;
              }
            }
          }
        } else {
          matchedItem = allItems.find(i => i.name === itemKey);
          if (matchedItem) {
            const recs = studentRecords.filter(r => {
              if (r.item !== itemKey) return false;
              if (itemDateFilter === 'latest' || itemDateFilter === 'all') return true;
              return r.date === itemDateFilter;
            });
            if (recs.length > 0) {
              matchedRecord = [...recs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
            }
          }
        }

        if (matchedRecord && matchedItem) {
          const grade = matchedItem.isPaps
            ? getPapsGrade(matchedItem.name, student, matchedRecord.value)
            : getCustomItemGrade(matchedItem, matchedRecord.value);
          if (grade !== null && grade <= thresholdGrade) {
            qualifiedCount++;
          }
          const gradeLabel = matchedItem.recordType === 'level'
            ? getLevelEvaluationLabel(matchedRecord.value)
            : (grade !== null ? `${grade}등급` : null);
          itemResults[itemKey] = {
            valueText: `${matchedRecord.value}${matchedItem.unit || ''}`,
            grade,
            gradeLabel,
            numericValue: parseFloat(String(matchedRecord.value)) || 0,
          };
        } else {
          itemResults[itemKey] = {
            valueText: '-',
            grade: null,
            gradeLabel: null,
            numericValue: null,
          };
        }
      });

      const isQualified = qualifiedCount >= effectiveMin;
      const awardScore = isQualified ? 5 : 4;

      return {
        ...student,
        itemResults,
        qualifiedCount,
        isQualified,
        awardScore,
      };
    });
  }, [
    isMultiItemMode,
    school,
    selectedItems,
    allStudents,
    selectedClubId,
    sportsClubs,
    itemGradeFilter,
    itemClassNumFilter,
    allRecords,
    allItems,
    itemDateFilter,
    multiGradeThreshold,
    multiMinCount,
  ]);

  const sortedMultiItemData = useMemo(() => {
    if (!multiSort.length) return multiItemTableData;
    return [...multiItemTableData].sort((a, b) => {
      for (const sort of multiSort) {
        const { column, direction } = sort;
        const isAsc = direction === 'ascending';
        let comparison = 0;

        if (column === 'grade' || column === 'classNum' || column === 'studentNum') {
          comparison = (parseFloat(String(a[column])) || 0) - (parseFloat(String(b[column])) || 0);
        } else if (column === 'name' || column === 'gender') {
          comparison = String(a[column]).localeCompare(String(b[column]));
        } else if (column === 'qualifiedCount') {
          comparison = a.qualifiedCount - b.qualifiedCount;
        } else if (column === 'awardScore') {
          comparison = a.awardScore - b.awardScore;
        } else if (column.startsWith('multi_')) {
          const itemKey = column.replace('multi_', '');
          const resA = a.itemResults[itemKey];
          const resB = b.itemResults[itemKey];
          const gradeA = resA?.grade ?? 99;
          const gradeB = resB?.grade ?? 99;
          if (gradeA !== gradeB) {
            comparison = gradeA - gradeB;
          } else {
            const numA = resA?.numericValue ?? -999999;
            const numB = resB?.numericValue ?? -999999;
            comparison = numA - numB;
          }
        }

        if (comparison !== 0) {
          return isAsc ? comparison : -comparison;
        }
      }
      return 0;
    });
  }, [multiItemTableData, multiSort]);

  const handleToggleMultiItem = (itemKey: string) => {
    setSelectedItems(prev => {
      const cleaned = prev.filter(k => k !== 'theory-exam' && !k.startsWith('period:'));
      if (cleaned.includes(itemKey)) {
        return cleaned.filter(k => k !== itemKey);
      }
      return [...cleaned, itemKey];
    });
    setItemDateFilter('latest');
    clearAllFilters();
  };

  const handleSelectSingleOnlyItem = (itemKey: string) => {
    setSelectedItems([itemKey]);
    setItemDateFilter('latest');
    clearAllFilters();
    setIsItemSelectorOpen(false);
  };

  const handleApplyGraduationPreset = () => {
    setSelectedItems(PAPS_CORE_FACTORS.map(f => `factor:${f}`));
    setMultiGradeThreshold('2');
    setMultiMinCount(3);
    setItemDateFilter('latest');
    clearAllFilters();
    setIsItemSelectorOpen(false);
  };

  const handleItemDownloadExcel = () => {
    if (isMultiItemMode) {
      if (sortedMultiItemData.length === 0) {
        toast({
          variant: 'destructive',
          title: t('c.afterschool.teacher.AfterschoolBillingModal.29'),
          description: t('c.pe.RecordBrowser.19'),
        });
        return;
      }

      if (multiGradeThreshold !== 'all') {
        const dataToExport = sortedMultiItemData.map(s => ({
          '학년': s.grade,
          '반': s.classNum,
          '번호': s.studentNum,
          '이름': s.name,
          '성별': s.gender || '-',
          '점수': s.awardScore,
        }));
        const fileName = `등급선별_점수_${multiGradeThreshold}등급이상_${Math.min(multiMinCount, selectedItems.length)}개이상_${new Date().toISOString().split('T')[0]}.xlsx`;
        exportToExcel(fileName, dataToExport);
        toast({
          title: t('c.pe.RecordBrowser.31'),
          description: t('c.pe.RecordBrowser.47', { length: sortedMultiItemData.length }),
        });
        return;
      }

      const countLabel = '1·2등급 수';
      const dataToExport = sortedMultiItemData.map(s => {
        const row: Record<string, any> = {
          '학년': s.grade,
          '반': s.classNum,
          '번호': s.studentNum,
          '이름': s.name,
          '성별': s.gender || '-',
        };
        selectedItems.forEach(itemKey => {
          const label = getMultiItemLabel(itemKey);
          const res = s.itemResults[itemKey];
          row[`${label}_기록`] = res?.valueText || '-';
          row[`${label}_등급`] = res?.gradeLabel || (res?.grade ? `${res.grade}등급` : '-');
        });
        row[countLabel] = `${s.qualifiedCount}개`;
        return row;
      });

      const fileName = `다중종목_기록현황_${new Date().toISOString().split('T')[0]}.xlsx`;
      exportToExcel(fileName, dataToExport);
      toast({
        title: t('c.pe.RecordBrowser.31'),
        description: t('c.pe.RecordBrowser.51', { length: sortedMultiItemData.length }),
      });
      return;
    }

    if (sortedItemData.length === 0) {
      toast({
        variant: 'destructive',
        title: t('c.afterschool.teacher.AfterschoolBillingModal.29'),
        description: t('c.pe.RecordBrowser.19'),
      });
      return;
    }

    if (isPeriodSelected && currentPeriod) {
      const periodName = currentPeriod.name || '종합평가';
      const dataToExport = sortedItemData.map(s => {
        const row: any = {
          '학년': s.grade,
          '반': s.classNum,
          '번호': s.studentNum,
          '이름': s.name,
          '성별': s.gender || '-',
          '최근 측정일': (s as any).latestDate || '-',
        };
        periodItems.forEach((itemName: string) => {
          row[itemName] = (s as any).periodItemScores?.[itemName] ?? '-';
        });
        row['총점(합산)'] = (s as any).totalScore ?? '-';
        row['평가 결과'] = (s as any).evaluationResult || '-';
        row['순위'] = (s as any).rank ? `${(s as any).rank}/${(s as any).totalRanked}` : '-';
        return row;
      });
      const fileName = `${periodName}_종합평가_현황_${new Date().toISOString().split('T')[0]}.xlsx`;
      exportToExcel(fileName, dataToExport);
      toast({ title: t('c.pe.RecordBrowser.31'), description: t('c.pe.RecordBrowser.54', { periodName }) });
      return;
    }

    if (selectedItem === 'theory-exam') {
      const dataToExport = sortedItemData.map(s => ({
        '학년': s.grade,
        '반': s.classNum,
        '번호': s.studentNum,
        '이름': s.name,
        '성별': s.gender || '-',
        '평가 제목': (s as any).quizTitle || '-',
        '점수': (s as any).score || '-',
        '통합 여부': (s as any).passed ? '통과' : '미통과',
        '응시일': (s as any).latestDate || '-',
      }));
      const fileName = `이론평가_현황_${new Date().toISOString().split('T')[0]}.xlsx`;
      exportToExcel(fileName, dataToExport);
      toast({ title: t('c.pe.RecordBrowser.31'), description: t('c.pe.RecordBrowser.56') });
      return;
    }

    const itemInfo = allItems.find(i => i.name === selectedItem);
    const dataToExport = sortedItemData.map(s => {
      const row: any = {
        '학년': s.grade,
        '반': s.classNum,
        '번호': s.studentNum,
        '이름': s.name,
        '성별': s.gender || '-',
        '최근 측정일': (s as any).latestDate || '-',
      };

      if (itemInfo?.isCompound) {
        row['키(cm)'] = (s as any).height || '-';
        row['몸무게(kg)'] = (s as any).weight || '-';
      }

      const recordLabel = itemInfo?.name === '체질량지수(BMI)' ? 'BMI' : '기록';
      row[recordLabel] = (s as any).value !== undefined ? `${(s as any).value}${itemInfo?.unit || ''}` : '-';
      row['등급'] = (s as any).recordGradeLabel || ((s as any).recordGrade ? `${(s as any).recordGrade}등급` : '-');
      row['순위'] = (s as any).rank ? `${(s as any).rank}등` : '-';
      
      return row;
    });
    const fileName = `${selectedItem}_기록 현황_${new Date().toISOString().split('T')[0]}.xlsx`;
    exportToExcel(fileName, dataToExport);
    toast({
      title: t('c.pe.RecordBrowser.31'),
      description: t('c.pe.RecordBrowser.58', { selectedItem }),
    });
  };


  useEffect(() => {
    setClassNumFilter('all');
  }, [gradeFilter]);
  
  useEffect(() => {
    setItemClassNumFilter('all');
  }, [itemGradeFilter]);
  
  // 헤더 클릭: 같은 항목이면 오름차순↔내림차순 전환, 다른 항목이면 그 항목 오름차순
  const createSortHandler = (column: string, sortState: SortDescriptor[], setSortState: (descriptor: SortDescriptor[]) => void) => () => {
    const current = sortState[0];
    if (current && current.column === column) {
        setSortState([{ column, direction: current.direction === 'ascending' ? 'descending' : 'ascending' }]);
    } else {
        setSortState([{ column, direction: 'ascending' }]);
    }
  };

  const getSortIndicator = (column: string, sortState: SortDescriptor[]) => {
    const sort = sortState[0];
    if (!sort || sort.column !== column) return null;
    return (
        <span className="hidden sm:inline-block ml-0.5 text-[10px] font-normal">
            {sort.direction === 'ascending' ? '▲' : '▼'}
        </span>
    );
  };

  // 종목별 기록 테이블 헤더 구성
  const itemHeaders: { key: string; label: string; isNarrow?: boolean; isName?: boolean }[] = isPeriodSelected && currentPeriod ? [
    { key: 'grade', label: t('student.grade'), isNarrow: true },
    { key: 'classNum', label: t('student.class'), isNarrow: true },
    { key: 'studentNum', label: t('student.number'), isNarrow: true },
    { key: 'name', label: t('student.name'), isName: true },
    { key: 'gender', label: t('student.gender'), isNarrow: true },
    { key: 'latestDate', label: t('c.pe.RecordBrowser.59') },
    ...periodItems.map((itemName: string) => ({ key: itemName, label: itemName })),
    { key: 'totalScore', label: t('c.pe.RecordBrowser.60') },
    { key: 'evaluationResult', label: t('c.pe.RecordBrowser.61') },
    { key: 'rank', label: t('c.pe.team_balancer.StudentsTabContent.2') },
  ] : [
    { key: 'grade', label: t('student.grade'), isNarrow: true },
    { key: 'classNum', label: t('student.class'), isNarrow: true },
    { key: 'studentNum', label: t('student.number'), isNarrow: true },
    { key: 'name', label: t('student.name'), isName: true },
    { key: 'gender', label: t('student.gender'), isNarrow: true },
    ...(selectedItem === 'theory-exam' ? [
      { key: 'quizTitle', label: t('c.pe.RecordBrowser.62') },
      { key: 'score', label: '점수' },
      { key: 'latestDate', label: t('c.pe.RecordBrowser.63') },
      { key: 'passed', label: '통과' }
    ] : [
      { key: 'latestDate', label: t('c.pe.ClassAnalytics.31') },
      ...(selectedItemInfo?.isCompound ? [
        { key: 'height', label: t('c.pe.RecordBrowser.64') },
        { key: 'weight', label: t('c.pe.RecordBrowser.65') }
      ] : []),
      { key: 'value', label: selectedItemInfo?.name === '체질량지수(BMI)' ? 'BMI' : t('c.pe.ClassAnalytics.33') },
      { key: 'recordGrade', label: t('c.pe.student_record_lookup.StudentRecordLookup.22') },
      { key: 'rank', label: t('c.pe.team_balancer.StudentsTabContent.2') },
    ])
  ];


  const getDisplayHeader = (key: string) => {
    const cleanKey = key.replace(/점수|등급/g, '');
    if (cleanKey === '심폐지구력') return t('c.pe.RecordBrowser.66');
    if (cleanKey === '근력/근지구력') return t('c.pe.RecordBrowser.67');
    if (cleanKey === '체질량지수(BMI)') return 'BMI';
    if (cleanKey === '종합') return viewType === 'score' ? '종합' : '등급';
    return cleanKey;
  };

  const getDisplayCellValue = (val: any, isName = false) => {
    if (val === null || val === undefined || val === '') return '-';
    const str = String(val);
    if (isName) return str;
    return str.length > 5 ? str.slice(0, 5) : str;
  };

  return (
    <div className="w-full h-full flex-1 min-h-0 flex flex-col space-y-1.5 overflow-hidden">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'paps' | 'item' | 'student')} className="w-full flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* 슬림 컨트롤 상단 바: 탭 버튼 + 우측 액션 버튼 3종(인쇄, 내려받기, 클라우드 저장) */}
        <div className="flex items-center justify-between gap-1.5 bg-white p-1.5 sm:p-2 rounded-xl border border-slate-200/90 shadow-xs mb-1.5 shrink-0">
          <TabsList className="h-7 sm:h-8 p-0.5 bg-slate-100 border border-slate-200 shrink-0">
            <TabsTrigger value="paps" className="text-xs font-bold px-2.5 sm:px-3 py-1">{t('c.pe.student_record_lookup.StudentRecordLookup.15')}</TabsTrigger>
            <TabsTrigger value="item" className="text-xs font-bold px-2.5 sm:px-3 py-1">{t('c.pe.RecordBrowser.68')}</TabsTrigger>
            <TabsTrigger value="student" className="text-xs font-bold px-2.5 sm:px-3 py-1">{t('c.pe.RecordBrowser.69')}</TabsTrigger>
          </TabsList>

          <div className={cn("flex items-center gap-1 sm:gap-1.5 shrink-0", activeTab === 'student' && "hidden")}>
            {activeTab === 'item' && isAnyFilterActive && (
              <Button
                onClick={clearAllFilters}
                variant="outline"
                size="sm"
                className="h-7 sm:h-8 px-2 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 font-semibold gap-1 cursor-pointer"
                title={t('c.pe.RecordBrowser.70')}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('p.field_trip_registry.13')}</span>
              </Button>
            )}
            <Button
              onClick={() => setIsPrintDialogOpen(true)}
              variant="outline"
              size="sm"
              className="h-7 sm:h-8 px-2 sm:px-2.5 text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800 shadow-2xs gap-1 cursor-pointer"
              title={t('c.pe.RecordBrowser.71')}
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('c.pe.RecordBrowser.72')}</span>
            </Button>
            <Button 
              onClick={activeTab === 'paps' ? handleOpenPapsExportDialog : handleItemDownloadExcel} 
              variant="outline" 
              size="sm" 
              className="h-7 sm:h-8 px-2 text-xs" 
              disabled={activeTab === 'item' && selectedItems.length === 0}
              title={t('c.pe.RecordBrowser.73')}
            >
              <FileDown className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">{t('teacher_afterschool.btn_save_excel')}</span>
            </Button>
            <Button
              onClick={() => {
                setArchiveResult(null);
                setIsArchiveDialogOpen(true);
              }}
              size="sm"
              className="h-7 sm:h-8 px-2 sm:px-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs gap-1 cursor-pointer"
              title={t('c.pe.RecordBrowser.74')}
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('c.pe.RecordBrowser.75')}</span>
            </Button>
          </div>
        </div>

        <TabsContent value="paps" className="flex-1 min-h-0 flex flex-col space-y-1.5 overflow-hidden mt-0 data-[state=inactive]:hidden">
          {/* PAPS 종합 필터: 1줄 컴팩트 배치 */}
          <div className="flex items-center gap-1 sm:gap-1.5 bg-white p-1.5 sm:p-2 rounded-xl border border-slate-200/80 shadow-xs w-full overflow-hidden shrink-0">
            {/* 1. 클럽 */}
            <Select value={selectedClubId} onValueChange={(v) => { setSelectedClubId(v); if(v !== 'all') { setGradeFilter('all'); setClassNumFilter('all'); } }}>
              <SelectTrigger className="w-[54px] sm:w-[120px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 bg-slate-50 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {selectedClubId === 'all' ? t('c.pe.ClassAnalytics.7') : (sportsClubs.find(c => c.id === selectedClubId)?.name.slice(0, 4) || t('c.pe.ClassAnalytics.7'))}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('c.pe.Ranking.11')}</SelectItem>
                {sportsClubs.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>

            {/* 2. 학년 */}
            <Select
              value={gradeFilter}
              onValueChange={(value) => {
                setGradeFilter(value);
                setClassNumFilter('all');
                if(value !== 'all') setSelectedClubId('all');
              }}
            >
              <SelectTrigger className="w-[46px] sm:w-[85px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {gradeFilter === 'all' ? t('student.grade') : `${gradeFilter}학년`}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('p.field_trip_registry.9')}</SelectItem>
                {grades.map((grade) => (
                  <SelectItem key={grade} value={grade}>{t('c.pe.PeTaskRequestDialog.7', { grade })}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* 3. 반 */}
            <Select
              value={classNumFilter}
              onValueChange={setClassNumFilter}
              disabled={gradeFilter === 'all'}
            >
              <SelectTrigger className="w-[38px] sm:w-[75px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {classNumFilter === 'all' ? t('student.class') : `${classNumFilter}반`}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">전체 반</SelectItem>
                {classNumsByGrade[gradeFilter]?.map((classNum) => (
                  <SelectItem key={classNum} value={classNum}>{t('c.pe.team_balancer.SetupTabContent.4', { classNum })}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            {/* 4. 최근 (날짜): 모바일은 아이콘만 */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-7 sm:w-auto h-7 sm:h-8 p-0 sm:px-2 text-[11px] sm:text-xs justify-center sm:justify-start font-normal shrink-0" title={t('c.pe.RecordBrowser.76')}>
                  <CalendarIcon className="h-3.5 w-3.5 shrink-0 sm:mr-1" />
                  <span className="hidden sm:inline truncate">{dateFilter === 'latest' ? t('c.pe.RecordBrowser.77') : dateFilter ? format(dateFilter, "MM/dd") : t('c.pe.RecordBrowser.78')}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="flex w-auto flex-col space-y-2 p-2">
                <Select onValueChange={(value) => value === 'latest' ? setDateFilter('latest') : setDateFilter(new Date(value))}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t('c.pe.RecordBrowser.79')} />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="latest">최근 측정일 기준</SelectItem>
                    {availableDates.map(date => (
                      <SelectItem key={date} value={date}>{date}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="rounded-md border">
                  <Calendar mode="single" selected={dateFilter === 'latest' ? undefined : dateFilter} onSelect={(d) => setDateFilter(d)} />
                </div>
              </PopoverContent>
            </Popover>

            {/* 5. 등급 (형식) */}
            <Select value={viewType} onValueChange={(v) => setViewType(v as ViewType)}>
              <SelectTrigger className="w-[50px] sm:w-[90px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {viewType === 'grade' ? t('c.pe.student_record_lookup.StudentRecordLookup.22') : viewType === 'score' ? '점수' : t('c.pe.ClassAnalytics.33')}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="grade">{t('c.pe.student_record_lookup.StudentRecordLookup.22')}</SelectItem>
                <SelectItem value="score">점수</SelectItem>
                <SelectItem value="record">실제 기록</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* PAPS 종합 테이블: 내부 스크롤 (flex-1 min-h-0 overflow-y-auto) 및 상단 헤더 고정 */}
          <div className="flex-1 min-h-0 border rounded-xl bg-white overflow-y-auto overscroll-contain scrollbar-thin shadow-2xs">
            <Table className="w-full table-fixed">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 shadow-2xs">
                <TableRow className="h-8 bg-slate-100/90">
                  {finalFactorOrder.map(key => {
                    const columnKey = key.replace(/점수|등급/g, '');
                    const isNum = columnKey === '번호' || columnKey === '학년' || columnKey === '반';
                    const isGender = columnKey === '성별';
                    const isName = columnKey === '이름';
                    return (
                      <TableHead 
                        key={key} 
                        onClick={createSortHandler(columnKey, papsSort, setPapsSort)} 
                        className={cn(
                          "cursor-pointer hover:bg-muted p-0.5 sm:px-1 text-[10px] sm:text-xs font-bold select-none text-center whitespace-nowrap",
                          isNum ? "w-[30px] sm:w-[50px] md:w-[60px]" : isGender ? "w-[26px] sm:w-[44px] md:w-[52px]" : isName ? "w-[52px] sm:w-[90px] md:w-[105px]" : ""
                        )}
                        title={t('c.pe.RecordBrowser.80', { key })}
                      >
                        <span className="inline-block whitespace-nowrap">{getDisplayHeader(key)}</span>
                        {getSortIndicator(columnKey, papsSort)}
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedPapsData.length > 0 ? (
                  sortedPapsData.map((row, index) => (
                    <TableRow key={index} className="h-8 sm:h-9 hover:bg-slate-50/50">
                      {finalFactorOrder.map((key, cellIndex) => {
                        const displayKey = key.replace(/점수|등급/g, '');
                        const isNum = displayKey === '번호';
                        const isGender = displayKey === '성별';
                        const isName = displayKey === '이름';
                        return (
                          <TableCell 
                            key={cellIndex} 
                            className={cn(
                              "p-0.5 sm:px-1 text-[10px] sm:text-xs text-center whitespace-nowrap",
                              isName ? "font-bold truncate" : "font-medium truncate"
                            )}
                            title={String(row[displayKey] || '')}
                          >
                            {getDisplayCellValue(row[displayKey], isName)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={finalFactorOrder.length} className="h-20 text-center text-xs text-muted-foreground">
                      {t('c.pe.RecordBrowser.81')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="item" className="flex-1 min-h-0 flex flex-col space-y-1.5 overflow-hidden mt-0 data-[state=inactive]:hidden">
          {/* 종목별 기록 필터: 1줄 컴팩트 배치 */}
          <div className="flex items-center gap-1 sm:gap-1.5 bg-white p-1.5 sm:p-2 rounded-xl border border-slate-200/80 shadow-xs w-full overflow-hidden shrink-0">
            {/* 1. 종목 선택 (단일 / 다중 / 졸업사정 프리셋) */}
            <Popover open={isItemSelectorOpen} onOpenChange={setIsItemSelectorOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-[96px] sm:w-[165px] h-7 sm:h-8 text-[11px] sm:text-xs font-semibold px-1.5 sm:px-2.5 justify-between shrink-0"
                >
                  <span className="truncate">
                    {selectedItems.length === 0
                      ? t('c.pe.TournamentManagement.27')
                      : selectedItems.length === 1
                        ? isPeriodSelected
                          ? (currentPeriod ? `🏅 ${currentPeriod.name}` : '종합평가')
                          : selectedItems[0] === 'theory-exam'
                            ? t('c.pe.RecordBrowser.82')
                            : getMultiItemLabel(selectedItems[0])
                        : t('c.pe.RecordBrowser.83', { v: getMultiItemLabel(selectedItems[0]), v2: selectedItems.length - 1 })}
                  </span>
                  <ChevronDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-60" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                collisionPadding={12}
                className="w-[270px] sm:w-[300px] p-2 flex flex-col gap-2 max-h-[min(380px,var(--radix-popover-content-available-height))] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-1 pb-1.5 border-b shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-7 px-2 text-[11px] font-bold flex-1"
                    onClick={handleApplyGraduationPreset}
                  >
                    <Award className="h-3.5 w-3.5 mr-1 text-amber-500" />
                    {t('c.pe.RecordBrowser.84')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px] text-muted-foreground"
                    onClick={() => setSelectedItems([])}
                  >
                    {t('reset')}
                  </Button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-2 pr-1">
                  {/* PAPS 4대 체력 영역 (다중 선택) */}
                  <div className="space-y-1">
                    <div className="text-[10px] sm:text-xs font-extrabold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-sm">
                      {t('c.pe.RecordBrowser.85')}
                    </div>
                    {PAPS_CORE_FACTORS.map(factor => {
                      const key = `factor:${factor}`;
                      const checked = selectedItems.includes(key);
                      return (
                        <div
                          key={key}
                          onClick={() => handleToggleMultiItem(key)}
                          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 cursor-pointer text-xs"
                        >
                          <Checkbox checked={checked} onCheckedChange={() => {}} />
                          <span className="font-medium flex-1">{factor}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* PAPS 정규 종목 (다중 선택) */}
                  {itemsWithRecords.filter(i => i.isPaps).length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] sm:text-xs font-extrabold text-blue-600 bg-blue-50 px-2 py-1 rounded-sm">
                        {t('c.pe.RecordBrowser.86')}{itemsWithRecords.filter(i => i.isPaps).length})
                      </div>
                      {itemsWithRecords.filter(i => i.isPaps).map(item => {
                        const checked = selectedItems.includes(item.name);
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleToggleMultiItem(item.name)}
                            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 cursor-pointer text-xs"
                          >
                            <Checkbox checked={checked} onCheckedChange={() => {}} />
                            <span className="flex-1 truncate">{item.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 선택 및 기타 종목 (다중 선택) */}
                  {itemsWithRecords.filter(i => !i.isPaps).length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] sm:text-xs font-extrabold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-sm">
                        {t('c.pe.RecordBrowser.87')}{itemsWithRecords.filter(i => !i.isPaps).length})
                      </div>
                      {itemsWithRecords.filter(i => !i.isPaps).map(item => {
                        const checked = selectedItems.includes(item.name);
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleToggleMultiItem(item.name)}
                            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 cursor-pointer text-xs"
                          >
                            <Checkbox checked={checked} onCheckedChange={() => {}} />
                            <span className="flex-1 truncate">{item.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 단일 조회 전용 (기간 종합 평가 / 이론 평가) */}
                  <div className="space-y-1 pt-1 border-t">
                    <div className="text-[10px] font-bold text-slate-500 px-2 py-0.5">
                      {t('c.pe.RecordBrowser.88')}
                    </div>
                    {measurementPeriods.map(p => {
                      const key = `period:${p.id}`;
                      const isSel = selectedItems[0] === key && selectedItems.length === 1;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectSingleOnlyItem(key)}
                          className={cn(
                            "w-full text-left px-2 py-1 rounded text-xs font-bold text-blue-900 hover:bg-slate-100 flex items-center justify-between",
                            isSel && "bg-blue-50"
                          )}
                        >
                          <span className="truncate">🏅 {p.name}</span>
                          {isSel && <Check className="h-3.5 w-3.5 text-blue-600" />}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleSelectSingleOnlyItem('theory-exam')}
                      className={cn(
                        "w-full text-left px-2 py-1 rounded text-xs font-bold text-primary hover:bg-slate-100 flex items-center justify-between",
                        selectedItems[0] === 'theory-exam' && selectedItems.length === 1 && "bg-indigo-50"
                      )}
                    >
                      <span className="flex items-center">
                        <BookOpen className="h-3.5 w-3.5 mr-1.5" /> {' '}{t('p.teacher.pe.32')}
                      </span>
                      {selectedItems[0] === 'theory-exam' && selectedItems.length === 1 && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                    </button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* 2. 클럽 */}
            <Select value={selectedClubId} onValueChange={(v) => { setSelectedClubId(v); if(v !== 'all') { setItemGradeFilter('all'); setItemClassNumFilter('all'); } }}>
              <SelectTrigger className="w-[50px] sm:w-[110px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {selectedClubId === 'all' ? t('c.pe.ClassAnalytics.7') : (sportsClubs.find(c => c.id === selectedClubId)?.name.slice(0, 4) || t('c.pe.ClassAnalytics.7'))}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('c.pe.Ranking.11')}</SelectItem>
                {sportsClubs.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>

            {/* 3. 학년 */}
            <Select value={itemGradeFilter} onValueChange={(value) => {setItemGradeFilter(value); setItemClassNumFilter('all'); if(value !== 'all') setSelectedClubId('all');}}>
              <SelectTrigger className="w-[44px] sm:w-[80px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {itemGradeFilter === 'all' ? t('student.grade') : t('c.pe.RecordBrowser.89', { itemGradeFilter })}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('p.field_trip_registry.9')}</SelectItem>
                {grades.map((grade) => (
                  <SelectItem key={grade} value={grade}>{t('c.pe.PeTaskRequestDialog.7', { grade })}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* 4. 반 */}
            <Select
              value={itemClassNumFilter}
              onValueChange={setItemClassNumFilter}
              disabled={itemGradeFilter === 'all'}
            >
              <SelectTrigger className="w-[36px] sm:w-[70px] h-7 sm:h-8 text-[11px] sm:text-xs font-bold px-1 sm:px-2 shrink-0 [&>svg]:hidden sm:[&>svg]:block">
                <span className="truncate">
                  {itemClassNumFilter === 'all' ? t('student.class') : t('c.pe.RecordBrowser.90', { itemClassNumFilter })}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">전체 반</SelectItem>
                {classNumsByGrade[itemGradeFilter]?.map((classNum) => (
                  <SelectItem key={classNum} value={classNum}>{t('c.pe.team_balancer.SetupTabContent.4', { classNum })}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* 5. 날짜: 모바일은 아이콘만 */}
            {selectedItem && selectedItem !== 'theory-exam' && !isPeriodSelected && itemDatesForSelected.length > 0 && (
              <Select value={itemDateFilter} onValueChange={setItemDateFilter}>
                <SelectTrigger className="w-7 sm:w-auto h-7 sm:h-8 p-0 sm:px-2 text-[11px] sm:text-xs font-semibold shrink-0 justify-center sm:justify-start [&>svg]:hidden sm:[&>svg]:block" title={t('c.pe.RecordBrowser.91')}>
                  <CalendarIcon className="h-3.5 w-3.5 shrink-0 sm:mr-1" />
                  <span className="hidden sm:inline truncate">
                    {itemDateFilter === 'latest' ? t('c.pe.RecordBrowser.92') : itemDateFilter}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="latest">{t('c.pe.RecordBrowser.93')}</SelectItem>
                  {itemDatesForSelected.map(date => (
                    <SelectItem key={date} value={date}>{date}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* 6. 졸업사정 원클릭 프리셋 */}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleApplyGraduationPreset}
              className="h-7 sm:h-8 px-2 text-[11px] sm:text-xs font-semibold gap-1 shrink-0 ml-auto cursor-pointer"
              title={t('c.pe.RecordBrowser.94')}
            >
              <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="hidden md:inline">{t('c.pe.RecordBrowser.95')}</span>
              <span className="md:hidden">{t('c.pe.RecordBrowser.96')}</span>
            </Button>
          </div>

          {/* 다중 종목 등급 선별 조건 바 */}
          {isMultiItemMode && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs shadow-2xs shrink-0">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Award className="h-3.5 w-3.5 text-amber-500" />
                <span>{t('c.pe.RecordBrowser.97')}</span>
              </div>
              <Select value={multiGradeThreshold} onValueChange={(v) => setMultiGradeThreshold(v as 'all' | '1' | '2' | '3')}>
                <SelectTrigger className="w-[140px] h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('c.afterschool.teacher.AfterschoolBillingModal.46')}</SelectItem>
                  <SelectItem value="1">{t('c.pe.RecordBrowser.98')}</SelectItem>
                  <SelectItem value="2">{t('c.pe.RecordBrowser.99')}</SelectItem>
                  <SelectItem value="3">{t('c.pe.RecordBrowser.100')}</SelectItem>
                </SelectContent>
              </Select>

              {multiGradeThreshold !== 'all' && (
                <div className="flex items-center gap-1.5">
                  <Select
                    value={String(Math.min(multiMinCount, selectedItems.length))}
                    onValueChange={(v) => setMultiMinCount(Number(v))}
                  >
                    <SelectTrigger className="w-[95px] h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: selectedItems.length }, (_, idx) => idx + 1).map(n => (
                        <SelectItem key={n} value={String(n)}>{t('c.pe.RecordBrowser.101', { n })}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-slate-500 font-medium">{t('c.pe.RecordBrowser.102')}</span>
                </div>
              )}

              <Badge variant="secondary" className="ml-auto font-bold bg-slate-100 text-slate-800">
                {multiGradeThreshold !== 'all'
                  ? `전체 ${sortedMultiItemData.length}명 (5점: ${sortedMultiItemData.filter(s => s.isQualified).length}명 / 4점: ${sortedMultiItemData.filter(s => !s.isQualified).length}명)`
                  : t('c.pe.team_balancer.StudentsTabContent.1', { length: sortedMultiItemData.length })}
              </Badge>
            </div>
          )}

          {/* 종목별 기록 테이블: 내부 스크롤 (flex-1 min-h-0 overflow-y-auto) 및 상단 헤더 고정 */}
          {isMultiItemMode ? (
            <div className="flex-1 min-h-0 border rounded-xl bg-white overflow-y-auto overscroll-contain scrollbar-thin shadow-2xs">
              <Table className="w-full">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 shadow-2xs">
                  <TableRow className="h-8 bg-slate-100/90">
                    <TableHead onClick={createSortHandler('grade', multiSort, setMultiSort)} className="w-10 text-center cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold">
                      {t('c.pe.RecordBrowser.103', { v: getSortIndicator('grade', multiSort) })}
                    </TableHead>
                    <TableHead onClick={createSortHandler('classNum', multiSort, setMultiSort)} className="w-10 text-center cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold">
                      {t('c.pe.RecordBrowser.104', { v: getSortIndicator('classNum', multiSort) })}
                    </TableHead>
                    <TableHead onClick={createSortHandler('studentNum', multiSort, setMultiSort)} className="w-10 text-center cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold">
                      {t('c.pe.RecordBrowser.105', { v: getSortIndicator('studentNum', multiSort) })}
                    </TableHead>
                    <TableHead onClick={createSortHandler('name', multiSort, setMultiSort)} className="min-w-[60px] text-left cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold">
                      {t('c.pe.RecordBrowser.106', { v: getSortIndicator('name', multiSort) })}
                    </TableHead>
                    <TableHead onClick={createSortHandler('gender', multiSort, setMultiSort)} className="w-10 text-center cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold">
                      {t('c.pe.RecordBrowser.107', { v: getSortIndicator('gender', multiSort) })}
                    </TableHead>
                    {selectedItems.map(itemKey => (
                      <TableHead
                        key={itemKey}
                        onClick={createSortHandler(`multi_${itemKey}`, multiSort, setMultiSort)}
                        className="text-center min-w-[80px] sm:min-w-[100px] cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold"
                      >
                        {getMultiItemLabel(itemKey)}
                        {getSortIndicator(`multi_${itemKey}`, multiSort)}
                      </TableHead>
                    ))}
                    <TableHead onClick={createSortHandler('qualifiedCount', multiSort, setMultiSort)} className="text-center min-w-[80px] cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold text-indigo-700">
                      {multiGradeThreshold === 'all' ? '1·2등급 수' : t('c.pe.RecordBrowser.108', { multiGradeThreshold })}
                      {getSortIndicator('qualifiedCount', multiSort)}
                    </TableHead>
                    {multiGradeThreshold !== 'all' && (
                      <TableHead onClick={createSortHandler('awardScore', multiSort, setMultiSort)} className="text-center min-w-[70px] cursor-pointer hover:bg-slate-200/70 whitespace-nowrap p-1 text-[11px] sm:text-xs font-bold text-amber-600">
                        {t('c.pe.RecordBrowser.109', { v: getSortIndicator('awardScore', multiSort) })}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedMultiItemData.length > 0 ? (
                    sortedMultiItemData.map((s, idx) => (
                      <TableRow key={`${s.id}-${idx}`} className="h-9 sm:h-10 hover:bg-slate-50">
                        <TableCell className="p-1 text-center text-[11px] sm:text-xs">{s.grade}</TableCell>
                        <TableCell className="p-1 text-center text-[11px] sm:text-xs">{s.classNum}</TableCell>
                        <TableCell className="p-1 text-center text-[11px] sm:text-xs">{s.studentNum}</TableCell>
                        <TableCell className="p-1 text-left font-bold whitespace-nowrap text-[11px] sm:text-xs">{s.name}</TableCell>
                        <TableCell className="p-1 text-center text-[11px] sm:text-xs">{s.gender}</TableCell>
                        {selectedItems.map(itemKey => {
                          const res = s.itemResults[itemKey];
                          const threshold = multiGradeThreshold === 'all' ? 2 : Number(multiGradeThreshold);
                          const isQualified = res?.grade !== null && res?.grade !== undefined && res.grade <= threshold;
                          return (
                            <TableCell key={itemKey} className="p-1 text-center whitespace-nowrap text-[11px] sm:text-xs">
                              {res && res.valueText !== '-' ? (
                                <div className="inline-flex items-center gap-1">
                                  {res.grade !== null ? (
                                    <Badge
                                      variant={isQualified ? "default" : "secondary"}
                                      className={cn(
                                        "text-[10px] px-1.5 py-0 font-bold",
                                        isQualified && "bg-emerald-600 hover:bg-emerald-600 text-white"
                                      )}
                                    >
                                      {res.gradeLabel || `${res.grade}등급`}
                                    </Badge>
                                  ) : null}
                                  <span className="text-slate-500 text-[10px] sm:text-[11px]">{res.valueText}</span>
                                </div>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </TableCell>
                          );
                        })}
                        <TableCell className="p-1 text-center font-bold whitespace-nowrap text-[11px] sm:text-xs text-indigo-700">
                          {t('c.pe.RecordBrowser.110', { qualifiedCount: s.qualifiedCount, length: selectedItems.length })}
                        </TableCell>
                        {multiGradeThreshold !== 'all' && (
                          <TableCell className="p-1 text-center font-bold whitespace-nowrap text-[11px] sm:text-xs">
                            <Badge
                              variant={s.isQualified ? "default" : "secondary"}
                              className={cn(
                                "text-[11px] px-2 py-0.5 font-bold",
                                s.isQualified ? "bg-emerald-600 hover:bg-emerald-600 text-white" : "text-slate-600 bg-slate-100"
                              )}
                            >
                              {t('c.pe.RecordBrowser.111', { awardScore: s.awardScore })}
                            </Badge>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={(multiGradeThreshold !== 'all' ? 7 : 6) + selectedItems.length} className="h-20 text-center text-xs text-muted-foreground">
                        {t('c.pe.RecordBrowser.112')}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          ) : (
          <div className="flex-1 min-h-0 border rounded-xl bg-white overflow-y-auto overscroll-contain scrollbar-thin shadow-2xs">
            <Table className="w-full table-fixed">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 shadow-2xs">
                <TableRow className="h-8 bg-slate-100/90">
                  {itemHeaders.map((header) => {
                    const distinctVals = getDistinctColumnValues(header.key);
                    const activeFilteredVals = columnFilters[header.key];
                    const isColumnFiltered = activeFilteredVals !== undefined && activeFilteredVals.length < distinctVals.length;
                    const currentSearch = (columnSearchTerm[header.key] || '').toLowerCase();
                    const filteredDistinctVals = distinctVals.filter(v => v.toLowerCase().includes(currentSearch));
                    const isAllChecked = !activeFilteredVals || activeFilteredVals.length === distinctVals.length;

                    return (
                      <TableHead 
                        key={header.key} 
                        className={cn(
                          "p-0.5 sm:px-1 text-[11px] sm:text-xs font-bold select-none whitespace-nowrap text-center transition-colors group",
                          header.isNarrow ? "w-[40px] sm:w-[64px] md:w-[72px]" :
                          header.isName ? "w-[60px] sm:w-[95px] md:w-[110px]" : "",
                          isColumnFiltered && "bg-blue-100/80 text-blue-900 border-b-2 border-blue-600 font-extrabold"
                        )}
                        title={header.label}
                      >
                        <div className={cn("inline-flex items-center gap-0.5 sm:gap-1 w-full", header.isName ? "justify-start px-1" : "justify-center")}>
                          <span 
                            onClick={createSortHandler(header.key, itemSort, setItemSort)} 
                            className="cursor-pointer hover:underline inline-flex items-center truncate"
                            title={t('c.pe.RecordBrowser.113')}
                          >
                            <span className="truncate">{header.label}</span>
                            {getSortIndicator(header.key, itemSort)}
                          </span>

                          {/* 엑셀 스타일 드롭다운 필터/정렬 트리거 버튼 */}
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className={cn(
                                  "h-4 w-4 sm:h-5 sm:w-5 p-0 rounded shrink-0 transition-colors",
                                  isColumnFiltered ? "text-blue-700 font-bold bg-blue-200/70 hover:bg-blue-200" : "text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                                )}
                                title={t('c.pe.RecordBrowser.114', { label: header.label })}
                              >
                                <Filter className={cn("h-2.5 w-2.5 sm:h-3 sm:w-3", isColumnFiltered && "fill-blue-700")} />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent align="start" className="w-56 p-2 space-y-2 shadow-xl border border-slate-200 text-xs bg-white z-50">
                              {/* 상단: 오름차순/내림차순 정렬 */}
                              <div className="space-y-0.5 pb-1.5 border-b border-slate-200">
                                <button
                                  onClick={() => handleSetSort(header.key, 'ascending')}
                                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-100 text-left font-medium text-slate-700"
                                >
                                  <ArrowUp className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                  <span>{t('c.afterschool.teacher.TeacherManagementTab.32')}</span>
                                </button>
                                <button
                                  onClick={() => handleSetSort(header.key, 'descending')}
                                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-100 text-left font-medium text-slate-700"
                                >
                                  <ArrowDown className="h-3.5 w-3.5 text-red-600 shrink-0" />
                                  <span>{t('c.afterschool.teacher.TeacherManagementTab.31')}</span>
                                </button>
                              </div>

                              {/* 중단: 필터 검색 입력창 */}
                              <div className="relative">
                                <Search className="absolute left-2 top-2 h-3 w-3 text-slate-400" />
                                <Input 
                                  placeholder={t('c.pe.RecordBrowser.115')}
                                  value={columnSearchTerm[header.key] || ''}
                                  onChange={e => setColumnSearchTerm(prev => ({ ...prev, [header.key]: e.target.value }))}
                                  className="h-7 pl-7 text-[11px] bg-slate-50 border-slate-200"
                                />
                              </div>

                              {/* (모두 선택) 체크박스 및 필터 해제 */}
                              <div className="flex items-center justify-between px-1 pt-1 border-b pb-1 text-[11px]">
                                <div className="flex items-center gap-1.5">
                                  <Checkbox 
                                    id={`filter-all-${header.key}`}
                                    checked={isAllChecked}
                                    onCheckedChange={(checked) => handleSelectAllColumnFilter(header.key, distinctVals, !!checked)}
                                  />
                                  <label htmlFor={`filter-all-${header.key}`} className="cursor-pointer font-semibold text-slate-700 text-xs">
                                    {t('c.pe.RecordBrowser.116')}
                                  </label>
                                </div>
                                {isColumnFiltered && (
                                  <button 
                                    onClick={() => clearColumnFilter(header.key)}
                                    className="text-[10px] text-blue-600 hover:underline font-bold"
                                  >
                                    {t('c.afterschool.teacher.AdminPanel.122')}
                                  </button>
                                )}
                              </div>

                              {/* 하단: 고유 값 체크박스 목록 (스크롤) */}
                              <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                                {filteredDistinctVals.length > 0 ? (
                                  filteredDistinctVals.map((val) => {
                                    const currentSelected = activeFilteredVals !== undefined ? activeFilteredVals : distinctVals;
                                    const isChecked = currentSelected.includes(val);
                                    return (
                                      <div 
                                        key={val} 
                                        onClick={() => handleToggleColumnFilterValue(header.key, val, distinctVals)}
                                        className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-100 cursor-pointer text-[11px]"
                                      >
                                        <Checkbox 
                                          id={`filter-${header.key}-${val}`}
                                          checked={isChecked}
                                          onCheckedChange={() => {}}
                                        />
                                        <span className="truncate flex-1 font-medium text-slate-700">{val}</span>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="text-center py-2 text-[10px] text-muted-foreground">
                                    {t('c.pe.RecordBrowser.117')}
                                  </div>
                                )}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedItemData.length > 0 ? (
                  sortedItemData.map((s, idx) => (
                    <TableRow key={`${s.id}-${idx}`} className="h-8 sm:h-9 hover:bg-slate-50/50">
                      {isPeriodSelected && currentPeriod ? (
                        <>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.grade}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.classNum}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.studentNum}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center font-bold text-[11px] sm:text-xs whitespace-nowrap truncate">{s.name}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.gender || '-'}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{(s as any).latestDate || '-'}</TableCell>
                          {periodItems.map((itemName: string) => {
                            const score = (s as any).periodItemScores?.[itemName];
                            return (
                              <TableCell key={itemName} className="p-0.5 sm:px-1 text-center font-medium text-[11px] sm:text-xs whitespace-nowrap">
                                {score !== null && score !== undefined ? score : '-'}
                              </TableCell>
                            );
                          })}
                          <TableCell className="p-0.5 sm:px-1 text-center font-bold text-[11px] sm:text-xs whitespace-nowrap text-blue-700">
                            {(s as any).totalScore !== null && (s as any).totalScore !== undefined ? (s as any).totalScore : '-'}
                          </TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center whitespace-nowrap">
                            {(s as any).evaluationResult === '매우잘함' ? (
                              <Badge className="bg-indigo-100 text-indigo-800 border-indigo-300 font-bold hover:bg-indigo-100 text-[10px] sm:text-xs px-1.5 py-0">{t('ui.hw_grade.매우잘함')}</Badge>
                            ) : (s as any).evaluationResult === '잘함' ? (
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-bold hover:bg-emerald-100 text-[10px] sm:text-xs px-1.5 py-0">{t('ui.hw_grade.잘함')}</Badge>
                            ) : (s as any).evaluationResult === '보통' ? (
                              <Badge className="bg-blue-100 text-blue-800 border-blue-300 font-bold hover:bg-blue-100 text-[10px] sm:text-xs px-1.5 py-0">{t('ui.hw_grade.보통')}</Badge>
                            ) : (s as any).evaluationResult === '노력요함' ? (
                              <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-bold hover:bg-amber-100 text-[10px] sm:text-xs px-1.5 py-0">노력요함</Badge>
                            ) : (s as any).evaluationResult && (s as any).evaluationResult !== '-' ? (
                              <Badge variant="outline" className="bg-slate-100 text-slate-800 border-slate-300 font-bold text-[10px] sm:text-xs px-1.5 py-0">{(s as any).evaluationResult}</Badge>
                            ) : (
                              <span className="text-muted-foreground text-xs">-</span>
                            )}
                          </TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap text-slate-600 font-medium">
                            {(s as any).rank ? `${(s as any).rank}/${(s as any).totalRanked}` : '-'}
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.grade}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.classNum}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.studentNum}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center font-bold text-[11px] sm:text-xs whitespace-nowrap truncate">{s.name}</TableCell>
                          <TableCell className="p-0.5 sm:px-1 text-center text-[11px] sm:text-xs whitespace-nowrap">{s.gender || '-'}</TableCell>
                          {selectedItem === 'theory-exam' ? (
                            <>
                              <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).quizTitle)}</TableCell>
                              <TableCell className="p-0.5 text-center font-semibold text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).score)}</TableCell>
                              <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).latestDate, true)}</TableCell>
                              <TableCell className="p-0.5 text-center">
                                {(s as any).passed !== undefined ? (
                                  (s as any).passed ? 
                                    <Badge className="bg-green-100 text-green-700 text-[10px] px-1 py-0">통과</Badge> : 
                                    <Badge variant="destructive" className="text-[10px] px-1 py-0">미통과</Badge>
                                ) : '-'}
                              </TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).latestDate, true)}</TableCell>
                              {allItems.find(i => i.name === selectedItem)?.isCompound && (
                                <>
                                  <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).height)}</TableCell>
                                  <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">{getDisplayCellValue((s as any).weight)}</TableCell>
                                </>
                              )}
                              <TableCell className="p-0.5 text-center font-bold text-[11px] sm:text-xs truncate">
                                {(s as any).value !== undefined && (s as any).value !== null ? getDisplayCellValue(`${(s as any).value}${allItems.find(i => i.name === selectedItem)?.unit || ''}`, true) : '-'}
                              </TableCell>
                              <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">
                                {(s as any).recordGradeLabel ? (
                                  selectedItemInfo?.recordType === 'level' ? (
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px] px-1.5 py-0 font-bold",
                                        (s as any).recordGradeLabel === '잘함'
                                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                          : (s as any).recordGradeLabel === '보통'
                                          ? "bg-sky-100 text-sky-800 border-sky-300"
                                          : "bg-amber-100 text-amber-900 border-amber-300"
                                      )}
                                    >
                                      {(s as any).recordGradeLabel}
                                    </Badge>
                                  ) : (
                                    (s as any).recordGradeLabel
                                  )
                                ) : '-'}
                              </TableCell>
                              <TableCell className="p-0.5 text-center text-[11px] sm:text-xs truncate">
                                {(s as any).rank ? `${(s as any).rank}/${(s as any).totalRanked}` : '-'}
                              </TableCell>
                            </>
                          )}
                        </>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={itemHeaders.length} className="h-20 text-center text-xs text-muted-foreground">
                      {selectedItem ? t('c.pe.RecordBrowser.81') : t('c.pe.RecordBrowser.118')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          )}
        </TabsContent>

        <TabsContent value="student" className="m-0 data-[state=active]:flex data-[state=active]:flex-1 min-h-0 flex-col overflow-hidden data-[state=inactive]:hidden">
          <StudentRecordLookup
            allStudents={allStudents}
            allItems={allItems}
            allRecords={allRecords}
            schoolName={school}
          />
        </TabsContent>
            </Tabs>

      {/* ─── 체육 측정 결과 Google Drive 아카이빙 다이얼로그 ─── */}
      <Dialog open={isArchiveDialogOpen} onOpenChange={setIsArchiveDialogOpen}>
        <DialogContent className="sm:max-w-[480px] w-[95vw] rounded-2xl p-5">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                <CloudUpload className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900">
                  {t('c.pe.RecordBrowser.119')}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  {t('c.pe.RecordBrowser.120')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            {/* 옵션 1: 6학년 졸업 사정회용 */}
            <div
              onClick={() => setArchiveMode('grade6-graduation')}
              className={cn(
                "p-3.5 rounded-xl border transition-all cursor-pointer space-y-1",
                archiveMode === 'grade6-graduation'
                  ? "bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-400"
                  : "bg-slate-50/80 border-slate-200 hover:bg-slate-100/70"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" />
                  {t('c.pe.RecordBrowser.121')}
                </span>
                <Badge className="bg-indigo-600 text-white text-[10px] px-1.5 py-0">{t('c.pe.RecordBrowser.122')}</Badge>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed pl-3.5">
                {t('c.pe.RecordBrowser.123')}
              </p>
            </div>

            {/* 옵션 2: 전교생 PAPS 종합 결과 */}
            <div
              onClick={() => setArchiveMode('all-paps')}
              className={cn(
                "p-3.5 rounded-xl border transition-all cursor-pointer space-y-1",
                archiveMode === 'all-paps'
                  ? "bg-indigo-50/70 border-indigo-400 ring-1 ring-indigo-400"
                  : "bg-slate-50/80 border-slate-200 hover:bg-slate-100/70"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
                  {t('c.pe.RecordBrowser.124')}
                </span>
                <Badge variant="outline" className="text-[10px] text-slate-600 px-1.5 py-0">{t('p.field_trip_registry.9')}</Badge>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed pl-3.5">
                {t('c.pe.RecordBrowser.125')}
              </p>
            </div>

            {/* 성공 결과 카드 */}
            {archiveResult && archiveResult.success && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{t('c.pe.RecordBrowser.126')}</span>
                </div>
                <p className="text-[11px] text-emerald-700 font-mono">
                  {t('c.pe.RecordBrowser.127', { fileName: archiveResult.fileName })}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  {archiveResult.webViewLink && (
                    <Button
                      size="sm"
                      onClick={() => window.open(archiveResult.webViewLink, '_blank')}
                      className="h-7 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    >
                      <span>{t('c.pe.RecordBrowser.128')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  )}
                  {archiveResult.folderUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(archiveResult.folderUrl, '_blank')}
                      className="h-7 text-xs font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-100 gap-1"
                    >
                      <HardDrive className="w-3 h-3" />
                      <span>{t('c.pe.RecordBrowser.129')}</span>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 border-t border-slate-100 flex flex-row items-center justify-between sm:justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsArchiveDialogOpen(false)}
              disabled={isArchiving}
              className="text-xs font-bold text-slate-600"
            >
              {t('close')}
            </Button>
            <Button
              size="sm"
              onClick={handleExportToDrive}
              disabled={isArchiving}
              className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs cursor-pointer"
            >
              {isArchiving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('c.pe.RecordBrowser.130')}</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{t('c.pe.RecordBrowser.131')}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PAPS 종합 종목 선택 다운로드 / 인쇄 다이얼로그 */}
      <Dialog open={isPapsExportDialogOpen} onOpenChange={setIsPapsExportDialogOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>{t('c.pe.RecordBrowser.132')}</DialogTitle>
            <DialogDescription className="text-xs">
              {t('c.pe.RecordBrowser.133')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {t('c.pe.RecordBrowser.134', { length: selectedExportFactors.length, length2: PAPS_EXPORT_FACTOR_KEYS.length })}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setSelectedExportFactors(PAPS_EXPORT_FACTOR_KEYS)}
                >
                  {t('select_all')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => setSelectedExportFactors([])}
                >
                  {t('deselect_all')}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
              {PAPS_EXPORT_FACTOR_KEYS.map((factorKey) => {
                const isChecked = selectedExportFactors.includes(factorKey);
                const label = getFactorDisplayLabel(factorKey);
                return (
                  <label
                    key={factorKey}
                    htmlFor={`paps-export-${factorKey}`}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors",
                      isChecked ? "border-primary/50 bg-primary/5" : "border-border hover:bg-muted/50"
                    )}
                  >
                    <Checkbox
                      id={`paps-export-${factorKey}`}
                      checked={isChecked}
                      onCheckedChange={() => handleToggleExportFactor(factorKey)}
                    />
                    <span className="truncate">{label}</span>
                  </label>
                );
              })}
            </div>

            {canSplitPapsByClass && (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-semibold text-slate-700">{t('c.pe.RecordBrowser.135')}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPapsExportMode('single')}
                    className={cn(
                      "rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                      papsExportMode === 'single'
                        ? "border-primary bg-primary/5 text-primary font-bold"
                        : "border-border hover:bg-muted/50 text-slate-700"
                    )}
                  >
                    <div>{t('c.pe.RecordBrowser.136')}</div>
                    <div className="text-[10px] font-normal text-muted-foreground mt-0.5">{t('c.pe.RecordBrowser.137')}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPapsExportMode('per-class-zip')}
                    className={cn(
                      "rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                      papsExportMode === 'per-class-zip'
                        ? "border-primary bg-primary/5 text-primary font-bold"
                        : "border-border hover:bg-muted/50 text-slate-700"
                    )}
                  >
                    <div>{t('c.pe.RecordBrowser.138')}</div>
                    <div className="text-[10px] font-normal text-muted-foreground mt-0.5">{t('c.pe.RecordBrowser.139')}</div>
                  </button>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex-row justify-end gap-2 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsPapsExportDialogOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleConfirmPapsPrint}
              disabled={selectedExportFactors.length === 0}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              {t('p.parents.volunteer.85')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmPapsExcelDownload}
              disabled={selectedExportFactors.length === 0}
            >
              <FileDown className="mr-1.5 h-3.5 w-3.5" />
              {t('teacher_afterschool.btn_save_excel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PAPS 개인별/학급별 결과 통지표 인쇄 다이얼로그 */}
      <PapsReportPrintDialog
        open={isPrintDialogOpen}
        onOpenChange={setIsPrintDialogOpen}
        allStudents={allStudents}
        allItems={allItems}
        allRecords={allRecords}
        initialGrade={gradeFilter}
        initialClassNum={classNumFilter}
      />
    </div>
  );
}
