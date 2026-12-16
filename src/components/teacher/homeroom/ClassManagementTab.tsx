'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  BookOpen,
  MessageSquare,
  BarChart3,
  Edit2,
  FolderOpen,
  LayoutGrid,
  Sparkles,
  Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  onDailyMemoUpdate,
  saveDailyMemo,
  getDailyMemos,
  onHomeworksUpdate,
  addHomework,
  updateHomework,
  deleteHomework,
  toggleHomeworkConfirmation,
  onHomeworkChecksUpdate,
  setHomeworkCheck,
  batchSetHomeworkCheck,
  onBehaviorsUpdate,
  addBehaviorRecord,
  deleteBehaviorRecord,
  onConsultationsUpdate,
  saveConsultation,
  onRecurringHomeworksUpdate,
  updateRecurringHomework,
} from '@/lib/services/homeroomClassService';
import type {
  HomeroomDailyMemo,
  HomeroomHomework,
  HomeroomHomeworkCheck,
  HomeroomBehaviorRecord,
  HomeroomConsultation,
  RecurringHomework,
} from '@/lib/types/homeroomClass';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { HomeworkPresentationModal } from './HomeworkPresentationModal';
import { DailyMemoFullscreenModal } from './DailyMemoFullscreenModal';
import { GradeMaterialsTab } from './GradeMaterialsTab';
import { ClassToolsMainTab } from './tools/ClassToolsMainTab';
import { MemoTabContent } from './class-management/MemoTabContent';
import { HomeworkTabContent } from './class-management/HomeworkTabContent';
import { BehaviorTabContent } from './class-management/BehaviorTabContent';
import { ReviewTabContent } from './class-management/ReviewTabContent';
import { MatrixTabContent } from './class-management/MatrixTabContent';
import { BehaviorInputDialog } from './class-management/BehaviorInputDialog';
import { EditHomeworkDialog } from './class-management/EditHomeworkDialog';
import { MemoHistoryDialog } from './class-management/MemoHistoryDialog';
import { startClassStateSync, startTeacherPrefsSync } from '@/lib/services/classStateSync';
import { buildClassRecordExport, downloadHtml } from '@/lib/services/homeroomClassExport';
import { useSystemAcademicYear } from '@/lib/services/academicCalendarService';
import { ClassRecordExportDialog, type ClassRecordExportOptions } from './class-management/ClassRecordExportDialog';
import { useTranslation } from '@/hooks/use-translation';

interface ClassManagementTabProps {
  classKey: string;
  classLabel: string;
  students: MasterStudent[];
  userEmail?: string;
}

export const ClassManagementTab: React.FC<ClassManagementTabProps> = ({
  classKey,
  classLabel,
  students,
  userEmail,
}) => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const systemYear = useSystemAcademicYear();
  const [isExporting, setIsExporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // 학급 기록 내보내기(보관용 HTML) — 학년도 넘기기 전 백업
  const handleExportClassRecords = async (opts: ClassRecordExportOptions) => {
    if (!classKey || isExporting) return;
    setIsExporting(true);
    try {
      const { html, fileName } = await buildClassRecordExport({
        classKey,
        classLabel,
        academicYear: systemYear || new Date().getFullYear(),
        students: students.map((s) => ({
          id: s.studentId || s.id || '',
          name: s.name,
          num: s.studentNum || '',
          gender: s.gender,
          photoUrl: s.photoUrl || null,
        })),
        exportedBy: userEmail,
        includePhotos: opts.includePhotos,
        includeCounsel: opts.includeCounsel,
      });
      setExportOpen(false);
      downloadHtml(html, fileName);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.1'), description: t('c.teacher.homeroom.ClassManagementTab.2', { fileName }) });
    } catch (err: any) {
      console.error(err);
      toast({ variant: 'destructive', title: t('c.teacher.homeroom.ClassManagementTab.3'), description: err?.message || t('c.teacher.homeroom.ClassManagementTab.4') });
    } finally {
      setIsExporting(false);
    }
  };

  // 내부 탭 상태: 'seating' (수업 도구: 자리배치/칭찬, 뽑기, 모둠, 칠판알림, 숙제확인) | 'behavior' (행동 기록) | 'review' (기록 조회/상담) | 'matrix' (월별 현황) | 'materials' (학년 자료 공유) | 'memo' | 'homework'
  const [subTab, setSubTab] = useState<'memo' | 'homework' | 'behavior' | 'review' | 'matrix' | 'materials' | 'seating'>('seating');
  const [toolsSubTool, setToolsSubTool] = useState<'seating' | 'praise' | 'picker' | 'teams' | 'memo' | 'homework'>('seating');

  // 1. 일일 메모 상태
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const todayDisplay = useMemo(() => {
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const d = new Date();
    return `${format(d, 'yyyy년 M월 d일')} (${days[d.getDay()]}요일)`;
  }, []);
  const [memoContent, setMemoContent] = useState('');
  const [isMemoFullscreenOpen, setIsMemoFullscreenOpen] = useState(false);

  // 2. 숙제 상태 및 일자별 관리 상태
  const [homeworks, setHomeworks] = useState<HomeroomHomework[]>([]);
  const [homeworkChecks, setHomeworkChecks] = useState<HomeroomHomeworkCheck[]>([]);
  const [newHwTitle, setNewHwTitle] = useState('');
  const [editingHw, setEditingHw] = useState<HomeroomHomework | null>(null);
  const [editHwTitle, setEditHwTitle] = useState('');
  const [isPresModalOpen, setIsPresModalOpen] = useState(false);
  const [presMode, setPresMode] = useState<'single' | 'all'>('single');
  const [presTargetHw, setPresTargetHw] = useState<HomeroomHomework | null>(null);

  // 일자별 숙제 탐색 듀얼 모드 상태
  const [selectedHwDate, setSelectedHwDate] = useState<string>(todayStr);
  const [selectedHwId, setSelectedHwId] = useState<string | null>(null);
  const [dateNavMode, setDateNavMode] = useState<'dropdown' | 'calendar'>('dropdown');
  const [calCurrentDate, setCalCurrentDate] = useState<Date>(new Date());

  // 3. 행동 기록 상태
  const [behaviors, setBehaviors] = useState<HomeroomBehaviorRecord[]>([]);
  const [behaviorSearch, setBehaviorSearch] = useState('');
  const [isBehaviorModalOpen, setIsBehaviorModalOpen] = useState(false);
  const [selectedStudentForBehavior, setSelectedStudentForBehavior] = useState<MasterStudent | null>(null);
  const [behaviorInput, setBehaviorInput] = useState('');

  // 4. 기록 조회 및 상담 메모 상태
  const [reviewSearch, setReviewSearch] = useState('');
  const [selectedStudentForReview, setSelectedStudentForReview] = useState<MasterStudent | null>(null);
  const [consultations, setConsultations] = useState<Record<string, HomeroomConsultation>>({});
  const [consultInput, setConsultInput] = useState('');

  // 5. 월별 숙제 매트릭스 필터
  const [matrixMonth, setMatrixMonth] = useState<string>('all');

  // ─── 수업 도구 상태(칭찬·보상·팀·아바타·위젯 설정 등) 서버 동기화 — 다른 기기에서도 같은 상태
  useEffect(() => startClassStateSync(classKey), [classKey]);
  useEffect(() => startTeacherPrefsSync(userEmail), [userEmail]);

  // ─── 실시간 데이터 구독 ──────────────────────────────────────────
  useEffect(() => {
    if (!classKey) return;

    // 1. 일일 메모 구독
    const unsubMemo = onDailyMemoUpdate(classKey, todayStr, (memo) => {
      setMemoContent(memo?.content || '');
    });

    // 2. 숙제 목록 및 체크 구독
    const unsubHw = onHomeworksUpdate(classKey, (hws) => setHomeworks(hws));
    const unsubHwChecks = onHomeworkChecksUpdate(classKey, (checks) => setHomeworkChecks(checks));

    // 3. 행동 관찰 기록 구독
    const unsubBehaviors = onBehaviorsUpdate(classKey, (recs) => setBehaviors(recs));

    // 4. 상담 메모 구독
    const unsubConsults = onConsultationsUpdate(classKey, (map) => setConsultations(map));

    // 5. 정기 과제 자동 트리거 (오늘 날짜에 해당하는 반복 과제 자동 등록)
    const unsubRecurring = onRecurringHomeworksUpdate(classKey, async (recurringList) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayDateStr = format(today, 'yyyy-MM-dd');

      for (const item of recurringList) {
        if (!item.isActive) continue;
        // 종료일 초과 시 스킵
        if (item.endDate && todayDateStr > item.endDate) continue;
        // 시작일 이전 스킵
        if (todayDateStr < item.startDate) continue;
        // 이미 오늘 트리거됐으면 스킵
        if (item.lastTriggeredDate === todayDateStr) continue;

        let shouldTrigger = false;

        if (item.frequency === 'monthly' && item.monthDay != null) {
          shouldTrigger = today.getDate() === item.monthDay;
        } else if (item.weekDay != null) {
          const todayWeekDay = today.getDay();
          if (item.frequency === 'weekly') {
            shouldTrigger = todayWeekDay === item.weekDay;
          } else if (item.frequency === 'biweekly') {
            const start = new Date(item.startDate);
            start.setHours(0, 0, 0, 0);
            if (todayWeekDay === item.weekDay) {
              const msPerWeek = 7 * 24 * 3600 * 1000;
              const weeksSinceStart = Math.round((today.getTime() - start.getTime()) / msPerWeek);
              shouldTrigger = weeksSinceStart % 2 === 0;
            }
          }
        }

        if (shouldTrigger) {
          const days = ['일', '월', '화', '수', '목', '금', '토'];
          const dateWithDay = `${todayDateStr} (${days[today.getDay()]})`;
          await addHomework(classKey, `[정기] ${item.title}`, todayDateStr, dateWithDay, '');
          await updateRecurringHomework(classKey, item.id, { lastTriggeredDate: todayDateStr });
        }
      }
    });

    return () => {
      unsubMemo();
      unsubHw();
      unsubHwChecks();
      unsubBehaviors();
      unsubConsults();
      unsubRecurring();
    };
  }, [classKey, todayStr]);

  // 학생별 행동기록 카운트 맵
  const behaviorCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    behaviors.forEach((b) => {
      map[b.studentId] = (map[b.studentId] || 0) + 1;
    });
    return map;
  }, [behaviors]);

  // 담임교사 미확인 활성 숙제 개수
  const activeHwCount = useMemo(() => {
    return homeworks.filter((h) => !h.isTeacherConfirmed).length;
  }, [homeworks]);

  // ─── 일일 알림 메모 핸들러 ──────────────────────────────────────────
  const [isMemoHistoryOpen, setIsMemoHistoryOpen] = useState(false);
  const [memoHistoryList, setMemoHistoryList] = useState<HomeroomDailyMemo[]>([]);
  const [isLoadingMemos, setIsLoadingMemos] = useState(false);
  const [selectedHistoryMemo, setSelectedHistoryMemo] = useState<HomeroomDailyMemo | null>(null);

  const handleOpenMemoHistory = async () => {
    setIsMemoHistoryOpen(true);
    setIsLoadingMemos(true);
    try {
      const list = await getDailyMemos(classKey);
      setMemoHistoryList(list);
      if (list.length > 0) {
        setSelectedHistoryMemo(list[0]);
      } else {
        setSelectedHistoryMemo(null);
      }
    } catch (err) {
      console.error(err);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.7'), description: t('c.teacher.homeroom.ClassManagementTab.8'), variant: 'destructive' });
    } finally {
      setIsLoadingMemos(false);
    }
  };

  const handleApplyHistoryMemo = (memo: HomeroomDailyMemo) => {
    setMemoContent(memo.content);
    setIsMemoHistoryOpen(false);
    toast({
      title: t('c.teacher.homeroom.ClassManagementTab.9'),
      description: t('c.teacher.homeroom.ClassManagementTab.10', { date: memo.date }),
    });
  };

  const handleSaveMemo = async (contentToSave?: string) => {
    const content = contentToSave !== undefined ? contentToSave : memoContent;
    try {
      await saveDailyMemo(classKey, todayStr, content, userEmail);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.11'), description: t('c.teacher.homeroom.ClassManagementTab.12') });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.document_form.10'), description: t('c.teacher.homeroom.ClassManagementTab.13'), variant: 'destructive' });
    }
  };

  // ─── 숙제 핸들러 ──────────────────────────────────────────
  const handleAddHomework = async () => {
    if (!newHwTitle.trim()) return;
    try {
      const days = ['일', '월', '화', '수', '목', '금', '토'];
      const targetD = new Date(selectedHwDate + 'T12:00:00');
      const dayName = isNaN(targetD.getTime()) ? '' : ` (${days[targetD.getDay()]})`;
      const dateWithDay = `${selectedHwDate}${dayName}`;
      const newId = await addHomework(classKey, newHwTitle.trim(), selectedHwDate, dateWithDay, userEmail);
      setNewHwTitle('');
      setSelectedHwId(newId);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.14'), description: t('c.teacher.homeroom.ClassManagementTab.15', { newHwTitle, selectedHwDate }) });
    } catch (err) {
      console.error(err);
      toast({ title: t('p.parents.setup.11'), description: t('c.teacher.homeroom.ClassManagementTab.16'), variant: 'destructive' });
    }
  };

  const handleToggleHwCheck = async (hwId: string, studentId: string, studentName: string) => {
    const existing = homeworkChecks.find((c) => c.hwId === hwId && c.studentId === studentId);
    const newChecked = existing ? !existing.checked : true;
    try {
      await setHomeworkCheck(classKey, hwId, studentId, studentName, newChecked, todayStr);
    } catch (err) {
      console.error(err);
    }
  };

  const handleBatchToggleHw = async (hwId: string) => {
    const hwChecks = homeworkChecks.filter((c) => c.hwId === hwId && c.checked);
    const isAllDone = students.length > 0 && students.every((s) => hwChecks.some((c) => c.studentId === (s.studentId || s.id)));
    const targetChecked = !isAllDone;

    const studentList = students.map((s) => ({
      id: s.studentId || s.id || '',
      name: s.name,
    }));

    try {
      await batchSetHomeworkCheck(classKey, hwId, studentList, targetChecked, todayStr);
      toast({
        title: targetChecked ? t('c.teacher.homeroom.ClassManagementTab.17') : t('c.teacher.homeroom.ClassManagementTab.18'),
        description: `모든 학생의 숙제 상태가 ${targetChecked ? '완료' : '미완료'}로 변경되었습니다.`,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteHomework = async (hwId: string) => {
    if (!confirm(t('c.teacher.homeroom.ClassManagementTab.20'))) return;
    try {
      await deleteHomework(classKey, hwId);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.21') });
    } catch (err) {
      console.error(err);
      toast({ title: t('p.inbox.29'), variant: 'destructive' });
    }
  };

  const handleToggleHwConfirmation = async (hwId: string, isConfirmed: boolean) => {
    try {
      await toggleHomeworkConfirmation(classKey, hwId, isConfirmed);
      if (isConfirmed && selectedHwId === hwId) {
        const nextActive = homeworks.find((h) => h.id !== hwId && !h.isTeacherConfirmed);
        setSelectedHwId(nextActive ? nextActive.id : null);
      }
      toast({
        title: isConfirmed ? t('c.teacher.homeroom.ClassManagementTab.22') : t('c.teacher.homeroom.ClassManagementTab.23'),
        description: isConfirmed
          ? t('c.teacher.homeroom.ClassManagementTab.24')
          : t('c.teacher.homeroom.ClassManagementTab.25'),
      });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.teacher.homeroom.ParentConsultationTab.5'), variant: 'destructive' });
    }
  };

  const handleSaveEditHw = async () => {
    if (!editingHw || !editHwTitle.trim()) return;
    try {
      await updateHomework(classKey, editingHw.id, editHwTitle.trim());
      setEditingHw(null);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.26') });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.parents_apply.AbsenceEditDialog.24'), variant: 'destructive' });
    }
  };

  // ─── 행동 기록 핸들러 ──────────────────────────────────────────
  const handleOpenBehaviorModal = (student: MasterStudent) => {
    setSelectedStudentForBehavior(student);
    setBehaviorInput('');
    setIsBehaviorModalOpen(true);
  };

  const handleSaveBehavior = async () => {
    if (!selectedStudentForBehavior || !behaviorInput.trim()) return;
    const sid = selectedStudentForBehavior.studentId || selectedStudentForBehavior.id || '';
    try {
      await addBehaviorRecord(
        classKey,
        sid,
        selectedStudentForBehavior.name,
        selectedStudentForBehavior.studentNum || undefined,
        behaviorInput.trim(),
        todayStr,
        userEmail
      );
      setIsBehaviorModalOpen(false);
      setBehaviorInput('');
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.27'), description: t('c.teacher.homeroom.ClassManagementTab.28', { name: selectedStudentForBehavior.name }) });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.29'), variant: 'destructive' });
    }
  };

  const handleDeleteBehavior = async (recordId: string) => {
    if (!confirm(t('c.teacher.homeroom.ClassManagementTab.30'))) return;
    try {
      await deleteBehaviorRecord(classKey, recordId);
      toast({ title: t('c.teacher.homeroom.seating.StudentDetailModal.32') });
    } catch (err) {
      console.error(err);
      toast({ title: t('p.inbox.29'), variant: 'destructive' });
    }
  };

  // ─── 보호자 상담 메모 핸들러 ──────────────────────────────────────────
  const handleSelectStudentForReview = (student: MasterStudent) => {
    setSelectedStudentForReview(student);
    const sid = student.studentId || student.id || '';
    setConsultInput(consultations[sid]?.content || '');
  };

  const handleSaveConsultMemo = async () => {
    if (!selectedStudentForReview) return;
    const sid = selectedStudentForReview.studentId || selectedStudentForReview.id || '';
    try {
      await saveConsultation(classKey, sid, selectedStudentForReview.name, consultInput, userEmail);
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.31') });
    } catch (err) {
      console.error(err);
      toast({ title: t('c.document_form.10'), variant: 'destructive' });
    }
  };

  const handleCopyBehaviorRecords = (student: MasterStudent) => {
    const sid = student.studentId || student.id || '';
    const studentRecs = behaviors.filter((b) => b.studentId === sid).sort((a, b) => a.date.localeCompare(b.date));
    if (studentRecs.length === 0) {
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.32'), description: t('c.teacher.homeroom.ClassManagementTab.33') });
      return;
    }

    const lines = studentRecs.map((r) => `${r.date}: ${r.content}`).join('\n');
    const fullText = `[${student.name} 행동 관찰 기록]\n${lines}`;

    navigator.clipboard.writeText(fullText).then(() => {
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.35'), description: t('c.teacher.homeroom.ClassManagementTab.36') });
    });
  };

  const handleCopyAIPrompt = (student: MasterStudent) => {
    const sid = student.studentId || student.id || '';
    const studentRecs = behaviors.filter((b) => b.studentId === sid).sort((a, b) => a.date.localeCompare(b.date));
    if (studentRecs.length === 0) {
      toast({ title: t('c.teacher.homeroom.ClassManagementTab.37'), description: t('c.teacher.homeroom.ClassManagementTab.38') });
      return;
    }

    const recordText = studentRecs.map((r) => `[${r.date}] ${r.content}`).join('\n');
    const prompt = `초등학교 학생 "${student.name}"의 행동 관찰 기록입니다:\n\n${recordText}\n\n다음을 따뜻하고 전문적인 교사의 시각으로 간결하고 명확하게 작성해주세요:\n1. 주요 행동 특성 및 태도\n2. 긍정적인 강점과 잠재력\n3. 지도 및 배려가 필요한 부분\n4. 생활기록부 '행동특성 및 종합의견' 추천 문안 (300자 내외)`;

    navigator.clipboard.writeText(prompt).then(() => {
      toast({
        title: t('c.teacher.homeroom.ClassManagementTab.40'),
        description: t('c.teacher.homeroom.ClassManagementTab.41'),
      });
    });
  };

  // ─── 엑셀 내보내기 ──────────────────────────────────────────
  const handleExportBehaviorExcel = () => {
    const rows: (string | number)[][] = [['번호', '이름', '관찰일자', '내용']];
    behaviors
      .sort((a, b) => (Number(a.studentNum) || 0) - (Number(b.studentNum) || 0) || a.date.localeCompare(b.date))
      .forEach((r) => {
        rows.push([r.studentNum || '', r.studentName, r.date, r.content]);
      });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, '행동기록');
    XLSX.writeFile(wb, `${classLabel}_행동관찰기록_${todayStr}.xlsx`);
    toast({ title: t('c.teacher.homeroom.class_management.HomeworkArchiveView.16') });
  };

  const handleExportHomeworkExcel = () => {
    let targetHws = homeworks;
    if (matrixMonth !== 'all') {
      targetHws = targetHws.filter((h) => h.date && h.date.startsWith(matrixMonth));
    }

    if (targetHws.length === 0) {
      toast({ title: t('c.teacher.homeroom.class_management.HomeworkArchiveView.5'), description: t('c.teacher.homeroom.ClassManagementTab.45') });
      return;
    }

    const header = ['번호', '이름', ...targetHws.map((h) => `${h.title}(${h.date})`), '완료율(%)'];
    const rows: (string | number)[][] = [header];

    students.forEach((s) => {
      const sid = s.studentId || s.id || '';
      let doneCount = 0;
      const checkCells = targetHws.map((hw) => {
        const isDone = homeworkChecks.some((c) => c.hwId === hw.id && c.studentId === sid && c.checked);
        if (isDone) doneCount++;
        return isDone ? 'O' : 'X';
      });
      const pct = targetHws.length > 0 ? Math.round((doneCount / targetHws.length) * 100) : 0;
      rows.push([s.studentNum || '', s.name, ...checkCells, `${pct}%`]);
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, '숙제현황');
    XLSX.writeFile(wb, `${classLabel}_숙제제출현황_${todayStr}.xlsx`);
    toast({ title: t('c.teacher.homeroom.class_management.HomeworkArchiveView.16') });
  };

  // 숙제 개별 제출자 카운트 계산 헬퍼
  const getHwStats = (hwId: string) => {
    const doneCount = students.filter((s) => {
      const sid = s.studentId || s.id || '';
      return homeworkChecks.some((c) => c.hwId === hwId && c.studentId === sid && c.checked);
    }).length;
    const totalCount = students.length;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    return { doneCount, totalCount, pct, isAllDone: totalCount > 0 && doneCount === totalCount };
  };

  // 1) 날짜별 등록된 숙제 목록 맵 (YYYY-MM-DD -> HomeroomHomework[])
  const homeworksByDate = useMemo(() => {
    const map = new Map<string, HomeroomHomework[]>();
    homeworks.forEach((hw) => {
      const d = hw.date || todayStr;
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(hw);
    });
    return map;
  }, [homeworks, todayStr]);

  // 2) 숙제가 등록된 일자 목록 (최신순 역정렬)
  const registeredDates = useMemo(() => {
    const dates = Array.from(homeworksByDate.keys());
    return dates.sort((a, b) => b.localeCompare(a));
  }, [homeworksByDate]);

  // 3) 각 날짜별 통계 (숙제 개수, 총 학생 수, 제출 현황 문자열, 전원 완료 여부, 개별 숙제별 상태 목록)
  const dateStatsMap = useMemo(() => {
    const map = new Map<string, {
      hwCount: number;
      totalStudents: number;
      avgDoneCount: number;
      isAllDone: boolean;
      summaryText: string;
      singleDoneCount?: number;
      items: Array<{
        id: string;
        title: string;
        doneCount: number;
        pct: number;
        isDone: boolean;
      }>;
    }>();

    const totalStudents = students.length;

    homeworksByDate.forEach((hws, dateKey) => {
      if (hws.length === 0) return;

      let allHwsDone = true;
      let sumDone = 0;

      const items = hws.map((hw) => {
        const checks = homeworkChecks.filter((c) => c.hwId === hw.id && c.checked);
        const doneCount = students.filter((s) => {
          const sid = s.studentId || s.id || '';
          return checks.some((c) => c.studentId === sid);
        }).length;
        sumDone += doneCount;
        const isDone = totalStudents > 0 && doneCount === totalStudents;
        if (!isDone) {
          allHwsDone = false;
        }
        const pct = totalStudents > 0 ? Math.round((doneCount / totalStudents) * 100) : 0;
        return {
          id: hw.id,
          title: hw.title,
          doneCount,
          pct,
          isDone,
        };
      });

      const avgDone = Math.round(sumDone / hws.length);
      const isSingle = hws.length === 1;
      const singleDone = isSingle ? sumDone : undefined;

      map.set(dateKey, {
        hwCount: hws.length,
        totalStudents,
        avgDoneCount: avgDone,
        isAllDone: totalStudents > 0 && allHwsDone,
        summaryText: isSingle ? `${singleDone}/${totalStudents}` : `${avgDone}/${totalStudents}`,
        singleDoneCount: singleDone,
        items,
      });
    });

    return map;
  }, [homeworksByDate, homeworkChecks, students]);

  // 4) 현재 선택된 날짜의 숙제 목록
  const currentDayHomeworks = useMemo(() => {
    return homeworksByDate.get(selectedHwDate) || [];
  }, [homeworksByDate, selectedHwDate]);

  // 5) 현재 선택된 숙제 객체
  const selectedHw = useMemo(() => {
    return currentDayHomeworks.find((hw) => hw.id === selectedHwId) || currentDayHomeworks[0] || null;
  }, [currentDayHomeworks, selectedHwId]);

  // 6) 선택된 날짜가 바뀌거나 숙제 목록이 변경될 때 활성 숙제 자동 선택
  useEffect(() => {
    if (currentDayHomeworks.length > 0) {
      if (!selectedHwId || !currentDayHomeworks.some((hw) => hw.id === selectedHwId)) {
        setSelectedHwId(currentDayHomeworks[0].id);
      }
    } else {
      setSelectedHwId(null);
    }
  }, [currentDayHomeworks, selectedHwId]);

  // 7) 달력 월간 날짜 그리드 데이터 계산
  const calendarDays = useMemo(() => {
    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const firstDayOfWeek = firstDay.getDay(); // 0: 일요일
    const totalDays = lastDay.getDate();

    const days: Array<{
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      stats?: {
        hwCount: number;
        totalStudents: number;
        avgDoneCount: number;
        isAllDone: boolean;
        summaryText: string;
        singleDoneCount?: number;
        items: Array<{
          id: string;
          title: string;
          doneCount: number;
          pct: number;
          isDone: boolean;
        }>;
      };
    }> = [];

    // 이전 달 패딩
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dNum = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, dNum);
      const dStr = format(prevDate, 'yyyy-MM-dd');
      days.push({
        dateStr: dStr,
        dayNum: dNum,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedHwDate,
        stats: dateStatsMap.get(dStr),
      });
    }

    // 이번 달 날짜들
    for (let d = 1; d <= totalDays; d++) {
      const curD = new Date(year, month, d);
      const dStr = format(curD, 'yyyy-MM-dd');
      days.push({
        dateStr: dStr,
        dayNum: d,
        isCurrentMonth: true,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedHwDate,
        stats: dateStatsMap.get(dStr),
      });
    }

    // 다음 달 패딩 (총 35개 또는 42개 맞춤)
    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let nextD = 1; nextD <= remaining; nextD++) {
        const nextDate = new Date(year, month + 1, nextD);
        const dStr = format(nextDate, 'yyyy-MM-dd');
        days.push({
          dateStr: dStr,
          dayNum: nextD,
          isCurrentMonth: false,
          isToday: dStr === todayStr,
          isSelected: dStr === selectedHwDate,
          stats: dateStatsMap.get(dStr),
        });
      }
    }

    return days;
  }, [calCurrentDate, todayStr, selectedHwDate, dateStatsMap]);

  return (
    <div className="space-y-6">
      {/* 상단 학급 정보 및 탭 네비게이션 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-black text-slate-800 tracking-tight whitespace-nowrap">{t('c.teacher.homeroom.ClassManagementTab.48', { classLabel })}</span>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-xs whitespace-nowrap">
              {t('c.teacher.homeroom.ClassManagementTab.49', { length: students.length })}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExportOpen(true)}
              disabled={isExporting}
              className="h-7 text-xs font-bold gap-1 rounded-lg px-2 cursor-pointer whitespace-nowrap"
              title={t('c.teacher.homeroom.ClassManagementTab.50')}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{isExporting ? t('c.teacher.homeroom.ClassManagementTab.51') : t('c.teacher.homeroom.ClassManagementTab.52')}</span>
            </Button>
            <ClassRecordExportDialog
              open={exportOpen}
              onOpenChange={setExportOpen}
              classLabel={classLabel}
              academicYear={systemYear || new Date().getFullYear()}
              exporting={isExporting}
              onExport={handleExportClassRecords}
            />
          </div>
          <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
            {t('c.teacher.homeroom.ClassManagementTab.53')}
          </p>
        </div>

        {/* 학급 교실 5대 메인 탭 전환 버튼 (수업 도구 허브, 행동 관찰, 기록·상담, 월별 현황, 자료 공유) */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0 overflow-x-auto whitespace-nowrap">
          <Button
            variant={subTab === 'seating' || subTab === 'memo' || subTab === 'homework' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => {
              setSubTab('seating');
              setToolsSubTool('seating');
            }}
            className={`h-7 sm:h-8 text-xs font-black gap-1.5 rounded-xl px-2.5 sm:px-3.5 whitespace-nowrap transition-all cursor-pointer ${
              subTab === 'seating' || subTab === 'memo' || subTab === 'homework'
                ? 'bg-[#0E6EB8] text-white shadow-xs hover:bg-[#1E629D]'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 shrink-0 ${subTab === 'seating' || subTab === 'memo' || subTab === 'homework' ? 'text-amber-300' : 'text-[#CEA320]'}`} />
            <span>{t('c.teacher.homeroom.ClassManagementTab.54')}</span>
          </Button>

          <Button
            variant={subTab === 'behavior' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSubTab('behavior')}
            className={`h-7 sm:h-8 text-xs font-bold gap-1 rounded-lg px-2 sm:px-3 whitespace-nowrap cursor-pointer ${subTab === 'behavior' ? 'bg-white text-emerald-700 shadow-xs hover:bg-white' : 'text-slate-600'}`}
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('c.teacher.homeroom.ClassManagementTab.55')}</span>
            {behaviors.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 bg-indigo-100 text-indigo-800 text-[10px] rounded-full">
                {behaviors.length}
              </span>
            )}
          </Button>

          <Button
            variant={subTab === 'review' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSubTab('review')}
            className={`h-7 sm:h-8 text-xs font-bold gap-1 rounded-lg px-2 sm:px-3 whitespace-nowrap cursor-pointer ${subTab === 'review' ? 'bg-white text-emerald-700 shadow-xs hover:bg-white' : 'text-slate-600'}`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>{t('c.teacher.homeroom.ClassManagementTab.56')}</span>
          </Button>

          <Button
            variant={subTab === 'matrix' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSubTab('matrix')}
            className={`h-7 sm:h-8 text-xs font-bold gap-1 rounded-lg px-2 sm:px-3 whitespace-nowrap cursor-pointer ${subTab === 'matrix' ? 'bg-white text-emerald-700 shadow-xs hover:bg-white' : 'text-slate-600'}`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('c.teacher.homeroom.ClassManagementTab.57')}</span>
          </Button>

          <Button
            variant={subTab === 'materials' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSubTab('materials')}
            className={`h-7 sm:h-8 text-xs font-bold gap-1 rounded-lg px-2 sm:px-3 whitespace-nowrap cursor-pointer ${subTab === 'materials' ? 'bg-white text-indigo-700 shadow-xs hover:bg-white' : 'text-slate-600'}`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>{t('c.teacher.homeroom.ClassManagementTab.58')}</span>
          </Button>
        </div>
      </div>

      {/* ────────────────── 1. 수업 도구 탭 (자리 배치, 발표자 뽑기, 모둠 나누기, 칠판 알림, 숙제 확인) ────────────────── */}
      {(subTab === 'seating' || subTab === 'memo' || subTab === 'homework') && (
        <ClassToolsMainTab
          classKey={classKey}
          classLabel={classLabel}
          students={students}
          userEmail={userEmail}
          initialTool={subTab === 'memo' ? 'memo' : subTab === 'homework' ? 'homework' : toolsSubTool}
          memoProps={{
            todayDisplay,
            memoContent,
            setMemoContent,
            handleSaveMemo,
            handleOpenMemoHistory,
            setIsMemoFullscreenOpen,
          }}
          homeworkProps={{
            dateNavMode,
            setDateNavMode,
            selectedHwDate,
            setSelectedHwDate,
            calCurrentDate,
            setCalCurrentDate,
            todayStr,
            registeredDates,
            dateStatsMap,
            newHwTitle,
            setNewHwTitle,
            handleAddHomework,
            homeworks,
            setPresMode,
            setIsPresModalOpen,
            currentDayHomeworks,
            getHwStats,
            selectedHw,
            setSelectedHwId,
            setPresTargetHw,
            setEditingHw,
            setEditHwTitle,
            handleDeleteHomework,
            homeworkChecks,
            handleToggleHwCheck,
            handleBatchToggleHw,
            calendarDays,
            onToggleConfirm: handleToggleHwConfirmation,
            activeHwCount,
          }}
        />
      )}

      {/* ────────────────── 3. 행동 관찰 기록 탭 ────────────────── */}
      {subTab === 'behavior' && (
        <BehaviorTabContent
          behaviors={behaviors}
          behaviorSearch={behaviorSearch}
          setBehaviorSearch={setBehaviorSearch}
          students={students}
          behaviorCountMap={behaviorCountMap}
          handleOpenBehaviorModal={handleOpenBehaviorModal}
        />
      )}

      {/* ────────────────── 4. 기록 조회 및 상담 메모 탭 ────────────────── */}
      {subTab === 'review' && (
        <ReviewTabContent
          selectedStudentForReview={selectedStudentForReview}
          setSelectedStudentForReview={setSelectedStudentForReview}
          reviewSearch={reviewSearch}
          setReviewSearch={setReviewSearch}
          students={students}
          behaviorCountMap={behaviorCountMap}
          handleSelectStudentForReview={handleSelectStudentForReview}
          behaviors={behaviors}
          handleCopyBehaviorRecords={handleCopyBehaviorRecords}
          handleCopyAIPrompt={handleCopyAIPrompt}
          handleDeleteBehavior={handleDeleteBehavior}
          consultInput={consultInput}
          setConsultInput={setConsultInput}
          handleSaveConsultMemo={handleSaveConsultMemo}
          handleExportBehaviorExcel={handleExportBehaviorExcel}
        />
      )}

      {/* ────────────────── 5. 월별 현황 매트릭스 탭 ────────────────── */}
      {subTab === 'matrix' && (
        <MatrixTabContent
          matrixMonth={matrixMonth}
          setMatrixMonth={setMatrixMonth}
          homeworks={homeworks}
          handleExportHomeworkExcel={handleExportHomeworkExcel}
          students={students}
          homeworkChecks={homeworkChecks}
        />
      )}
      {/* ────────────────── 5. 학년 자료 공유 탭 ────────────────── */}
      {subTab === 'materials' && (
        <GradeMaterialsTab
          classKey={classKey}
          classLabel={classLabel}
          userEmail={userEmail}
        />
      )}

      {/* ─── 행동 기록 입력 모달 ─── */}
      <BehaviorInputDialog
        isBehaviorModalOpen={isBehaviorModalOpen}
        setIsBehaviorModalOpen={setIsBehaviorModalOpen}
        selectedStudentForBehavior={selectedStudentForBehavior}
        todayDisplay={todayDisplay}
        behaviorInput={behaviorInput}
        setBehaviorInput={setBehaviorInput}
        handleSaveBehavior={handleSaveBehavior}
      />

      {/* ─── 숙제 이름 수정 모달 ─── */}
      <EditHomeworkDialog
        editingHw={editingHw}
        setEditingHw={setEditingHw}
        editHwTitle={editHwTitle}
        setEditHwTitle={setEditHwTitle}
        handleSaveEditHw={handleSaveEditHw}
      />

      {/* ─── 칠판 미제출자 프레젠테이션 모달 ─── */}
      <HomeworkPresentationModal
        isOpen={isPresModalOpen}
        onClose={() => setIsPresModalOpen(false)}
        mode={presMode}
        activeHw={presTargetHw}
        allHws={homeworks}
        students={students}
        checks={homeworkChecks}
        onCheckStudent={(hwId, sid, sname) => handleToggleHwCheck(hwId, sid, sname)}
        onSelectHw={(hw) => {
          setPresTargetHw(hw);
          setSelectedHwId(hw.id);
        }}
      />

      {/* ─── 일일 알림장 칠판 전체화면 모달 ─── */}
      <DailyMemoFullscreenModal
        isOpen={isMemoFullscreenOpen}
        onClose={() => setIsMemoFullscreenOpen(false)}
        dateStr={todayDisplay}
        initialContent={memoContent}
        onSave={async (content) => {
          setMemoContent(content);
          await saveDailyMemo(classKey, todayStr, content, userEmail);
        }}
        onOpenHistory={() => {
          setIsMemoFullscreenOpen(false);
          handleOpenMemoHistory();
        }}
      />

      {/* ─── 일자별 칠판 알림장 불러오기 다이얼로그 ─── */}
      <MemoHistoryDialog
        isMemoHistoryOpen={isMemoHistoryOpen}
        setIsMemoHistoryOpen={setIsMemoHistoryOpen}
        memoHistoryList={memoHistoryList}
        isLoadingMemos={isLoadingMemos}
        selectedHistoryMemo={selectedHistoryMemo}
        setSelectedHistoryMemo={setSelectedHistoryMemo}
        todayStr={todayStr}
        classLabel={classLabel}
        handleApplyHistoryMemo={handleApplyHistoryMemo}
      />
    </div>
  );
};
