'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  HandoverDocument,
  HandoverItem,
  HandoverPoolItem,
  HandoverStatus,
  HandoverReturningInfo
} from '@/lib/types/handover';
import { UserProfile, OrgStructure, GoogleDriveConfig } from '@/lib/types';
import {
  saveHandoverDraft,
  submitHandoverDocument,
  getHandoverPoolForTeacher,
  resolveTeacherAssignedDutiesList,
  filterPoolItemsForDuties,
  compareHandoverItemsAsc,
  inferHandoverPeriodFromDate,
  getHandoverStatusLabel,
  getHandoversByAuthor,
  CURRENT_SCHOOL_YEAR
} from '@/lib/services/handoverService';
import { isReturningTeacher, createEmptyReturningInfo, validateReturningInfo } from '@/lib/handover/returningTeacher';
import { ReturningTeacherInfoSection } from './ReturningTeacherInfoSection';
import { getOrgStructure, getGoogleDriveConfig } from '@/lib/services/settingsService';
import {
  resolveDriveFoldersForDuties,
  collectKnownDriveTaskUrls,
} from '@/lib/drive/deptFolderMapping';
import {
  HANDOVER_PERIOD_OPTIONS,
  HANDOVER_MANUAL_TIMING_OPTIONS,
  HANDOVER_MANUAL_MONTH_OPTIONS,
  resolveManualHandoverTiming,
  syncSystemDutyTasksIntoTimeline,
  dedupeSystemTasksAgainstApprovals,
  applyEditedTimelineItem,
  normalizeHandoverPeriodLabel,
} from '@/lib/handover/systemDutyBlueprints';
import { cn } from '@/lib/utils';
import { onAllCustomDutyWorkspacesUpdate } from '@/lib/services/customDutyService';
import type { CustomDutyWorkspace } from '@/lib/types/customDuty';
import { HandoverDutyTemplateBar } from './HandoverDutyTemplateBar';
import { HandoverTimelineItemCard } from './HandoverTimelineItemCard';
import { useHandoverDutyTemplateSync } from './useHandoverDutyTemplateSync';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Save,
  Send,
  Plus,
  Trash2,
  FolderOpen,
  Calendar,
  Layers,
  Sparkles,
  ExternalLink,
  Loader2,
  CheckCircle2,
  FileText,
  X,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import { format } from 'date-fns';
import { PrimaryDutyCombobox } from './PrimaryDutyCombobox';
import { useTranslation } from '@/hooks/use-translation';

const PERIOD_OPTIONS: string[] = [...HANDOVER_PERIOD_OPTIONS];
const MANUAL_TIMING_OPTIONS: string[] = [...HANDOVER_MANUAL_TIMING_OPTIONS];
const MANUAL_MONTH_OPTIONS: string[] = [...HANDOVER_MANUAL_MONTH_OPTIONS];

const CATEGORY_OPTIONS = [
  '교무기획',
  '학생안전',
  '봉사활동',
  '연구기획',
  '출결관리',
  '학교체육',
  '보건/건강',
  '방과후학교',
  '스쿨버스',
  '학년/학급운영',
  '행정/비품',
  '일반업무'
];

interface HandoverEditorProps {
  initialDocument?: HandoverDocument | null;
  defaultDuty?: string | null;
  currentUserProfile: UserProfile;
  year?: number;
  orgStructure?: Partial<OrgStructure> | null;
  onSaved?: (docId: string, status: HandoverStatus) => void;
}

export function HandoverEditor({
  initialDocument,
  defaultDuty,
  currentUserProfile,
  year = CURRENT_SCHOOL_YEAR,
  orgStructure,
  onSaved,
}: HandoverEditorProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [loadedOrg, setLoadedOrg] = useState<Partial<OrgStructure> | null>(orgStructure || null);
  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig | null>(null);
  const userEditedDutyRef = useRef<boolean>(false);
  const userEditedFolderRef = useRef<boolean>(Boolean(initialDocument?.folderUrl?.trim()));
  const lastAutoFolderUrlRef = useRef<string>('');

  const [docId, setDocId] = useState<string>(initialDocument?.id || '');
  const [selectedDuties, setSelectedDuties] = useState<string[]>(() => {
    const merged: string[] = [];
    if (initialDocument?.primaryDuty && initialDocument.primaryDuty.trim() !== '일반 교무 업무') {
      merged.push(initialDocument.primaryDuty.trim());
    }
    (initialDocument?.subDuties || []).forEach(d => {
      const t = d.trim();
      if (t && t !== '일반 교무 업무' && !merged.includes(t)) merged.push(t);
    });
    if (merged.length > 0) return merged;
    if (defaultDuty && defaultDuty.trim()) {
      return [defaultDuty.trim()];
    }
    if (orgStructure && currentUserProfile?.email) {
      const resolved = resolveTeacherAssignedDutiesList(
        currentUserProfile.email,
        orgStructure,
        currentUserProfile.dept
      );
      if (resolved.length > 0) return [resolved[0]];
    }
    return currentUserProfile.dept ? [`${currentUserProfile.dept} 총괄 업무`] : [];
  });
  const [folderUrl, setFolderUrl] = useState<string>(initialDocument?.folderUrl || '');
  const [contactInfo, setContactInfo] = useState<string>(
    initialDocument?.contactInfo || currentUserProfile.phoneNumber || currentUserProfile.email || ''
  );
  const [generalGuide, setGeneralGuide] = useState<string>(
    initialDocument?.generalGuide || ''
  );
  const [items, setItems] = useState<HandoverItem[]>(initialDocument?.items || []);
  // 귀임 교원 기재 사항 (조직도에서 귀임 체크된 교원만)
  const [returningInfo, setReturningInfo] = useState<HandoverReturningInfo | null>(
    initialDocument?.returningInfo || null
  );
  const [dismissedSystemTaskKeys, setDismissedSystemTaskKeys] = useState<string[]>(
    initialDocument?.dismissedSystemTaskKeys || []
  );
  const [status, setStatus] = useState<HandoverStatus>(initialDocument?.status || 'DRAFT');
  const [upgradedCustomWorkspaces, setUpgradedCustomWorkspaces] = useState<CustomDutyWorkspace[]>([]);
  const {
    dutyTimelineTemplates,
    persistAddedItem,
    persistEditedItem,
    persistRemovedItem,
    restoreDismissedForDuties,
    syncTimelineTemplates,
    resetTemplatesForDuties,
  } = useHandoverDutyTemplateSync(true);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  useEffect(() => {
    if (orgStructure) {
      setLoadedOrg(orgStructure);
    } else {
      getOrgStructure().then(org => {
        if (org) setLoadedOrg(org);
      });
    }
  }, [orgStructure]);

  useEffect(() => {
    getGoogleDriveConfig().then(cfg => {
      if (cfg) setDriveConfig(cfg);
    });
    const unsubWs = onAllCustomDutyWorkspacesUpdate((wsMap) => {
      const upgraded = Object.values(wsMap).filter(
        (ws) =>
          ws.status === 'upgraded' ||
          (Array.isArray(ws.enabledModules) && ws.enabledModules.length > 0)
      );
      setUpgradedCustomWorkspaces(upgraded);
    });
    return () => unsubWs();
  }, []);

  const teacherDeptName = useMemo(() => {
    const emailLower = (currentUserProfile?.email || '').trim().toLowerCase();
    const matchedDept = (loadedOrg?.departments || []).find(
      d =>
        d.headEmail?.trim().toLowerCase() === emailLower ||
        d.memberEmails?.some(m => m.trim().toLowerCase() === emailLower)
    );
    return matchedDept?.name || currentUserProfile?.dept || '';
  }, [loadedOrg?.departments, currentUserProfile?.email, currentUserProfile?.dept]);

  const isReturning = useMemo(
    () => isReturningTeacher(loadedOrg, currentUserProfile?.email) || Boolean(initialDocument?.returningInfo),
    [loadedOrg, currentUserProfile?.email, initialDocument?.returningInfo]
  );

  // 귀임 교원: 입력값이 없으면 같은 학년도 다른 업무 인계서에 적어 둔 내용을 가져오고, 없으면 빈 양식으로 시작
  useEffect(() => {
    if (!isReturning || returningInfo || !currentUserProfile?.email) return;
    let cancelled = false;
    getHandoversByAuthor(currentUserProfile.email, year)
      .then(docs => {
        if (cancelled) return;
        const sibling = docs.find(d => d.id !== docId && d.returningInfo);
        setReturningInfo(prev => prev || sibling?.returningInfo || createEmptyReturningInfo(year));
      })
      .catch(() => {
        if (!cancelled) setReturningInfo(prev => prev || createEmptyReturningInfo(year));
      });
    return () => {
      cancelled = true;
    };
  }, [isReturning, returningInfo, currentUserProfile?.email, year, docId]);

  const matchedDriveFolders = useMemo(
    () =>
      resolveDriveFoldersForDuties(
        selectedDuties,
        driveConfig,
        year,
        teacherDeptName,
        loadedOrg
      ),
    [selectedDuties, driveConfig, year, teacherDeptName, loadedOrg]
  );

  const knownDriveUrls = useMemo(
    () => collectKnownDriveTaskUrls(driveConfig, year),
    [driveConfig, year]
  );

  const folderUrlRef = useRef(folderUrl);
  useEffect(() => {
    folderUrlRef.current = folderUrl;
  }, [folderUrl]);

  // 선택된 주 업무명에 해당하는 Google Drive 부서 하위 업무 폴더 URL 자동 연동
  useEffect(() => {
    const primaryMatch = matchedDriveFolders[0];
    if (!primaryMatch?.folderUrl) return;
    if (userEditedFolderRef.current) return;

    const currentTrimmed = folderUrlRef.current.trim();
    const isUsingAutoOrEmpty =
      !currentTrimmed ||
      currentTrimmed === lastAutoFolderUrlRef.current ||
      knownDriveUrls.has(currentTrimmed);

    if (isUsingAutoOrEmpty) {
      if (currentTrimmed !== primaryMatch.folderUrl) {
        setFolderUrl(primaryMatch.folderUrl);
      }
      lastAutoFolderUrlRef.current = primaryMatch.folderUrl;
    }
  }, [matchedDriveFolders, knownDriveUrls]);

  // 접속한 교사의 조직도 배정 업무 중 대표 업무 1개를 기본 선택 (복수 업무 시 업무별 개별 작성 지원)
  useEffect(() => {
    if (!loadedOrg || !currentUserProfile?.email) return;
    if (userEditedDutyRef.current) return;

    const savedPrimary = initialDocument?.primaryDuty?.trim();
    const hasExplicitSaved =
      (Boolean(savedPrimary) &&
        savedPrimary !== '일반 교무 업무' &&
        savedPrimary !== (currentUserProfile.dept || '').trim()) ||
      Boolean(initialDocument?.subDuties && initialDocument.subDuties.length > 0);

    if (!hasExplicitSaved) {
      if (defaultDuty && defaultDuty.trim()) {
        setSelectedDuties([defaultDuty.trim()]);
        return;
      }
      const resolvedList = resolveTeacherAssignedDutiesList(
        currentUserProfile.email,
        loadedOrg,
        currentUserProfile.dept
      );
      if (resolvedList.length > 0) {
        setSelectedDuties([resolvedList[0]]);
      }
    }
  }, [loadedOrg, currentUserProfile?.email, currentUserProfile?.dept, initialDocument?.primaryDuty, initialDocument?.subDuties, defaultDuty]);

  // 시스템 고정 업무(스쿨버스, 안전지도, 봉사활동, 방과후, 체육 등) 타임라인 자동 동기화 (기안문 중복 차단 + 시기순 정렬)
  useEffect(() => {
    const isEditableDoc = status === 'DRAFT' || status === 'REJECTED';
    if (!isEditableDoc) return;
    if (!loadedOrg && selectedDuties.length === 0) return;

    setItems(prev => {
      const res = syncSystemDutyTasksIntoTimeline({
        currentItems: prev,
        selectedDuties,
        dismissedSystemTaskKeys,
        driveConfig,
        org: loadedOrg,
        year,
        teacherDeptName,
        pruneRemovedDuties: true,
        upgradedCustomWorkspaces,
        dutyTimelineTemplates,
      });
      return res.changed ? res.items : prev;
    });
  }, [selectedDuties, dismissedSystemTaskKeys, driveConfig, loadedOrg, year, teacherDeptName, status, upgradedCustomWorkspaces, dutyTimelineTemplates]);

  const [isLoadingPool, setIsLoadingPool] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);

  // 새 항목 추가용 폼 상태
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemPeriod, setNewItemPeriod] = useState<string>(MANUAL_TIMING_OPTIONS[0]);
  const [newItemMonth, setNewItemMonth] = useState<string>(MANUAL_MONTH_OPTIONS[0]);
  const [newItemCategory, setNewItemCategory] = useState(CATEGORY_OPTIONS[0]);
  // 수동 추가 항목의 기본 업무 분류 = 대표 업무가 배정된 부서 (조직도 업무 직책의 부서 → 없으면 본인 소속 부서)
  const dutyDeptCategory = useMemo(() => {
    const duty = (selectedDuties[0] || '').trim();
    const role = duty
      ? (loadedOrg?.customDutyRoles || []).find(r => r.roleName?.trim() === duty && r.deptName)
      : undefined;
    const dept = (role?.deptName || teacherDeptName || '').trim();
    if (!dept) return '';
    const short = dept.replace(/부$/, '');
    return CATEGORY_OPTIONS.find(c => c === dept || c === short) || dept;
  }, [selectedDuties, loadedOrg?.customDutyRoles, teacherDeptName]);
  const categoryOptions = useMemo(
    () => (dutyDeptCategory && !CATEGORY_OPTIONS.includes(dutyDeptCategory) ? [dutyDeptCategory, ...CATEGORY_OPTIONS] : CATEGORY_OPTIONS),
    [dutyDeptCategory]
  );
  useEffect(() => {
    if (dutyDeptCategory) setNewItemCategory(dutyDeptCategory);
  }, [dutyDeptCategory]);
  const [newItemSummary, setNewItemSummary] = useState('');
  const [newItemFolderUrl, setNewItemFolderUrl] = useState('');
  const [includeAddedInDutyTemplate, setIncludeAddedInDutyTemplate] = useState(true);

  // 1년간 누적 기안 불러오기
  const handleLoadAccumulatedPool = async () => {
    if (!currentUserProfile?.email) return;
    setIsLoadingPool(true);
    try {
      const allPoolItems = await getHandoverPoolForTeacher(currentUserProfile.email, year);
      const allAssignedDuties = resolveTeacherAssignedDutiesList(
        currentUserProfile.email,
        loadedOrg,
        teacherDeptName
      );
      const poolItems = filterPoolItemsForDuties(allPoolItems, selectedDuties, allAssignedDuties);
      if (poolItems.length === 0) {
        toast({
          title: t('c.handover.HandoverEditor.9'),
          description: t('c.handover.HandoverEditor.10'),
        });
        return;
      }

      // 기존 항목과 병합 (중복 방지)
      const existingDocIds = new Set(items.map(it => it.documentId).filter(Boolean));
      const existingTitles = new Set(items.map(it => it.documentTitle.trim()));

      const newConverted: HandoverItem[] = [];
      poolItems.forEach(p => {
        if ((p.documentId && existingDocIds.has(p.documentId)) || existingTitles.has(p.documentTitle.trim())) {
          return;
        }

        const inferredPeriod = inferHandoverPeriodFromDate(p.date);

        newConverted.push({
          id: `pool_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          documentId: p.documentId,
          sourceType: p.sourceType,
          documentTitle: p.documentTitle,
          docNo: p.docNo,
          category: p.category || '일반업무',
          period: inferredPeriod,
          date: p.date,
          ...(p.displayDateTime ? { displayDateTime: p.displayDateTime } : {}),
          summary: p.summary || '',
          folderUrl: p.folderUrl || '',
          attachments: p.attachments || [],
          createdAt: typeof p.createdAt === 'string' && p.createdAt ? p.createdAt : new Date().toISOString(),
        });
      });

      if (newConverted.length === 0) {
        toast({
          title: t('c.pe.TheoryExamManagement.12'),
          description: t('c.handover.HandoverEditor.11'),
        });
      } else {
        setItems(prev => dedupeSystemTasksAgainstApprovals([...prev, ...newConverted]).sort(compareHandoverItemsAsc));
        toast({
          title: t('c.handover.HandoverEditor.12'),
          description: t('c.handover.HandoverEditor.13', { length: newConverted.length }),
        });
      }
    } catch (err) {
      console.error('load pool error:', err);
      toast({
        variant: 'destructive',
        title: t('c.teacher.homeroom.ClassManagementTab.7'),
        description: t('c.handover.HandoverEditor.14'),
      });
    } finally {
      setIsLoadingPool(false);
    }
  };

  // 개별 수동 항목 추가
  const handleAddItem = () => {
    if (!newItemTitle.trim()) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverEditor.15') });
      return;
    }

    const targetDuty = selectedDuties[0] || '';
    const customTemplateItemId =
      includeAddedInDutyTemplate && targetDuty
        ? `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : undefined;
    // 추진 시기(학기 시작 전·1학기 중·…·월별)를 타임라인 그룹과 표시 라벨로 변환 (추진 일자는 지정하지 않음)
    const timingMeta = resolveManualHandoverTiming(newItemPeriod, newItemMonth);

    const newItem: HandoverItem = {
      id: `item_${Date.now()}`,
      sourceType: 'manual',
      ...(targetDuty ? { dutyName: targetDuty } : {}),
      documentTitle: newItemTitle.trim(),
      category: newItemCategory,
      period: timingMeta.period,
      timingKind: timingMeta.timingKind,
      sortOrder: timingMeta.sortOrder,
      scheduleLabel: timingMeta.scheduleLabel,
      date: '',
      summary: newItemSummary.trim(),
      folderUrl: newItemFolderUrl.trim(),
      includeInDutyTemplate: includeAddedInDutyTemplate,
      ...(customTemplateItemId ? { customTemplateItemId } : {}),
      createdAt: new Date().toISOString(),
    };

    setItems(prev => [...prev, newItem].sort(compareHandoverItemsAsc));
    if (includeAddedInDutyTemplate && targetDuty) {
      void persistAddedItem(targetDuty, newItem, currentUserProfile);
    }
    setNewItemTitle('');
    setNewItemSummary('');
    setNewItemFolderUrl('');
    toast({
      description:
        includeAddedInDutyTemplate && targetDuty
          ? t('c.handover.HandoverEditor.16', { targetDuty })
          : t('c.handover.HandoverEditor.17'),
    });
  };

  // 항목 수정 저장
  const handleSaveEditItem = (
    itemId: string,
    patch: { period: string; documentTitle: string; summary: string }
  ) => {
    if (!patch.documentTitle.trim()) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverEditor.18') });
      return;
    }
    const nextItems = applyEditedTimelineItem(items, itemId, patch);
    setItems(nextItems);
    setEditingItemId(null);

    const updatedItem = nextItems.find(it => it.id === itemId);
    void persistEditedItem(updatedItem, selectedDuties, currentUserProfile).then(learnedDuty => {
      toast({
        description: learnedDuty
          ? t('c.handover.HandoverEditor.19', { learnedDuty })
          : t('c.handover.HandoverEditor.20'),
      });
    });
  };

  // 항목 삭제
  const handleRemoveItem = (id: string) => {
    const target = items.find(it => it.id === id);
    if (
      target?.sourceType === 'system_auto' &&
      target.systemTaskKey &&
      !target.systemTaskKey.startsWith('tpl_added__')
    ) {
      setDismissedSystemTaskKeys(prev =>
        prev.includes(target.systemTaskKey!) ? prev : [...prev, target.systemTaskKey!]
      );
    }
    if (target) {
      void persistRemovedItem(target, selectedDuties, currentUserProfile);
    }
    if (editingItemId === id) {
      setEditingItemId(null);
    }
    setItems(prev => prev.filter(it => it.id !== id));
  };

  const handleRestoreDismissed = async () => {
    setDismissedSystemTaskKeys([]);
    await restoreDismissedForDuties(selectedDuties);
    toast({ description: t('c.handover.HandoverEditor.21') });
  };

  const handleSyncCurrentTimelineToTemplate = async () => {
    await syncTimelineTemplates({
      selectedDuties,
      items,
      dismissedSystemTaskKeys,
      includeAllManualItems: true,
      user: currentUserProfile,
    });
    toast({ description: t('c.handover.HandoverEditor.22') });
  };

  const handleResetDutyTemplates = async () => {
    setDismissedSystemTaskKeys([]);
    setItems(prev =>
      prev
        .filter(it => !it.systemTaskKey?.startsWith('tpl_added__'))
        .map(it =>
          it.sourceType === 'system_auto'
            ? { ...it, userEdited: false, isLearnedTemplateItem: false }
            : it
        )
    );
    await resetTemplatesForDuties(selectedDuties);
    toast({ description: t('c.handover.HandoverEditor.23') });
  };

  // 임시저장
  const handleSaveDraft = async () => {
    if (selectedDuties.length === 0) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverEditor.24') });
      return;
    }

    setIsSaving(true);
    try {
      const [primaryDuty, ...subDuties] = selectedDuties;

      await syncTimelineTemplates({
        selectedDuties,
        items,
        dismissedSystemTaskKeys,
        includeAllManualItems: false,
        user: currentUserProfile,
      });

      const savedId = await saveHandoverDraft(
        {
          id: docId || undefined,
          year,
          primaryDuty,
          subDuties,
          folderUrl: folderUrl.trim(),
          contactInfo: contactInfo.trim(),
          generalGuide: generalGuide.trim(),
          items,
          dismissedSystemTaskKeys,
          ...(isReturning && returningInfo ? { returningInfo } : {}),
          status: 'DRAFT',
        },
        currentUserProfile,
        year
      );

      setDocId(savedId);
      setStatus('DRAFT');
      toast({
        title: t('c.handover.HandoverEditor.25'),
        description: t('c.handover.HandoverEditor.26'),
      });
      onSaved?.(savedId, 'DRAFT');
    } catch (err) {
      console.error('save draft error:', err);
      toast({
        variant: 'destructive',
        title: t('c.document_form.10'),
        description: t('c.handover.HandoverEditor.27'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  // 최종 제출 (대기 상태로 전송)
  const handleSubmit = async () => {
    if (selectedDuties.length === 0) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverEditor.28') });
      return;
    }
    if (items.length === 0) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverEditor.29') });
      return;
    }

    if (isReturning) {
      const returningError = validateReturningInfo(returningInfo);
      if (returningError) {
        toast({ variant: 'destructive', description: returningError });
        return;
      }
    }

    const confirmed = window.confirm(
      t('c.handover.HandoverEditor.30')
    );
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const [primaryDuty, ...subDuties] = selectedDuties;

      await syncTimelineTemplates({
        selectedDuties,
        items,
        dismissedSystemTaskKeys,
        includeAllManualItems: false,
        user: currentUserProfile,
      });

      // 먼저 최신 데이터 저장
      const savedId = await saveHandoverDraft(
        {
          id: docId || undefined,
          year,
          primaryDuty,
          subDuties,
          folderUrl: folderUrl.trim(),
          contactInfo: contactInfo.trim(),
          generalGuide: generalGuide.trim(),
          items,
          dismissedSystemTaskKeys,
          ...(isReturning && returningInfo ? { returningInfo } : {}),
        },
        currentUserProfile,
        year
      );

      // 최종 제출 트리거
      const res = await submitHandoverDocument(savedId, currentUserProfile, year);
      setDocId(savedId);
      setStatus(res.status);

      toast({
        title: t('p.parents.apply.51'),
        description:
          t('c.handover.HandoverEditor.31'),
      });

      onSaved?.(savedId, res.status);
    } catch (err: any) {
      console.error('submit error:', err);
      toast({
        variant: 'destructive',
        title: t('p.parents.apply.53'),
        description: err.message || t('c.handover.HandoverEditor.32'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 시기별로 항목 그룹화 (먼저 만든 문서가 위로 오도록 생성일자·시각 오름차순 정렬)
  const groupedItems = PERIOD_OPTIONS.map(period => ({
    period,
    items: items
      .filter(it => normalizeHandoverPeriodLabel(it.period) === period)
      .sort(compareHandoverItemsAsc),
  }));

  const otherItems = items
    .filter(it => !PERIOD_OPTIONS.includes(normalizeHandoverPeriodLabel(it.period)))
    .sort(compareHandoverItemsAsc);

  return (
    <div className="space-y-6">
      {/* 상단 안내 바 및 기안 누적 불러오기 */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl shadow-2xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge className="bg-indigo-600 text-white font-bold text-xs">
              {t('c.handover.HandoverEditor.33', { year })}
            </Badge>
            <h2 className="font-black text-sm sm:text-base text-slate-900 tracking-tight">
              {t('c.handover.HandoverEditor.34')}
            </h2>
            <Badge variant="outline" className="border-indigo-300 text-indigo-800 text-[11px] font-bold">
              {getHandoverStatusLabel(status)}
            </Badge>
          </div>
          <p className="text-xs text-indigo-900">
            {t('c.handover.HandoverEditor.35')}
          </p>
        </div>

        <Button
          type="button"
          onClick={handleLoadAccumulatedPool}
          disabled={isLoadingPool}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-9 px-3.5 shrink-0 shadow-xs gap-1.5"
        >
          {isLoadingPool ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-300" />
          )}
          <span>{t('c.handover.HandoverEditor.36')}</span>
        </Button>
      </div>

      {/* 반려 / 수정 요청 사유 배너 */}
      {status === 'REJECTED' && initialDocument?.rejectionReason && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>{t('c.handover.HandoverEditor.37')}{' '} {initialDocument.rejectedBy ? `(${initialDocument.rejectedBy})` : ''}</span>
          </div>
          <p className="text-xs text-rose-700 pl-5 whitespace-pre-wrap">{initialDocument.rejectionReason}</p>
        </div>
      )}
      {status === 'REVISION_REQUESTED' && initialDocument?.revisionRequestReason && (
        <div className="p-3.5 bg-orange-50 border border-orange-300 rounded-2xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-orange-900">
            <AlertTriangle className="w-4 h-4 text-orange-600" />
            <span>
              {initialDocument.revisionRequestedByRole || t('ui.role.교감')} {' '}{t('c.handover.HandoverEditor.38')}
              {initialDocument.revisionRequestedBy ? ` (${initialDocument.revisionRequestedBy})` : ''}
            </span>
          </div>
          <p className="text-xs text-orange-800 pl-5 whitespace-pre-wrap">{initialDocument.revisionRequestReason}</p>
        </div>
      )}

      {/* 기본 정보 설정 카드 */}
      <Card className="border border-slate-200 rounded-2xl shadow-2xs">
        <CardHeader className="p-4 pb-2 border-b border-slate-100">
          <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            {t('c.handover.HandoverEditor.39')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-700 min-h-5 flex items-center gap-1">
                <span>{t('c.handover.HandoverEditor.40')}{' '} <span className="text-rose-500">*</span></span>
              </Label>
              <PrimaryDutyCombobox
                values={selectedDuties}
                onChange={(vals) => {
                  userEditedDutyRef.current = true;
                  setSelectedDuties(vals);
                }}
                orgStructure={loadedOrg}
                userEmail={currentUserProfile?.email}
                placeholder={t('c.handover.HandoverEditor.41')}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-700 min-h-5 flex items-center justify-between">
                <span>{t('c.handover.HandoverEditor.42', { length: selectedDuties.length })}</span>
                {selectedDuties.length > 0 && (
                  <span className="text-[10px] font-medium text-slate-400">{t('c.handover.HandoverEditor.43')}</span>
                )}
              </Label>
              <div className="min-h-9 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-1.5">
                {selectedDuties.length === 0 ? (
                  <span className="text-[11px] text-slate-400">{t('c.handover.HandoverEditor.44')}</span>
                ) : (
                  selectedDuties.map((duty, idx) => (
                    <Badge
                      key={duty}
                      variant={idx === 0 ? 'default' : 'outline'}
                      className={
                        idx === 0
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-2 py-0.5 gap-1 shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-indigo-800 border-indigo-200 text-[11px] font-semibold px-2 py-0.5 gap-1 shadow-2xs'
                      }
                    >
                      {idx === 0 && <span className="text-[9px] bg-white/20 px-1 rounded">{t('c.handover.HandoverEditor.45')}</span>}
                      <span>{duty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          userEditedDutyRef.current = true;
                          setSelectedDuties(prev => prev.filter(d => d !== duty));
                        }}
                        className={idx === 0 ? 'text-white/80 hover:text-white ml-0.5' : 'text-indigo-400 hover:text-rose-600 ml-0.5'}
                        title={t('c.handover.HandoverEditor.46', { duty })}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-700 min-h-5 flex items-center gap-1">
                <FolderOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{t('c.handover.HandoverEditor.47')}</span>
              </Label>
              <div className="flex gap-1.5">
                <Input
                  placeholder={t('c.handover.HandoverEditor.48')}
                  value={folderUrl}
                  onChange={e => {
                    const nextVal = e.target.value;
                    userEditedFolderRef.current = Boolean(nextVal.trim());
                    setFolderUrl(nextVal);
                  }}
                  className="h-9 text-xs bg-white border-slate-300 flex-1"
                />
                {folderUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(folderUrl, '_blank')}
                    className="h-9 px-2 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0"
                    title={t('c.handover.HandoverEditor.49')}
                  >
                    <ExternalLink className="w-3.5 h-3.5 mr-1" />
                    {t('c.document_form.DriveFilingHandoverCard.7')}
                  </Button>
                )}
              </div>
              {matchedDriveFolders.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {matchedDriveFolders.map((mf) => {
                    const isActive = folderUrl.trim() === mf.folderUrl;
                    return (
                      <button
                        key={mf.folderUrl}
                        type="button"
                        onClick={() => {
                          userEditedFolderRef.current = true;
                          lastAutoFolderUrlRef.current = mf.folderUrl;
                          setFolderUrl(mf.folderUrl);
                        }}
                        className={
                          isActive
                            ? 'text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-300'
                            : 'text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200 transition-colors'
                        }
                        title={t('c.handover.HandoverEditor.50', { label: mf.label })}
                      >
                        {isActive ? t('c.handover.HandoverEditor.51', { label: mf.label }) : mf.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-bold text-slate-700 min-h-5 flex items-center">
                {t('c.handover.HandoverEditor.52')}
              </Label>
              <Input
                placeholder={t('c.handover.HandoverEditor.53')}
                value={contactInfo}
                onChange={e => setContactInfo(e.target.value)}
                className="h-9 text-xs bg-white border-slate-300"
              />
            </div>
          </div>

          {isReturning && returningInfo && (
            <ReturningTeacherInfoSection
              value={returningInfo}
              onChange={setReturningInfo}
              authorName={currentUserProfile.name || ''}
              authorEmail={currentUserProfile.email || ''}
              currentSchoolYear={year}
              currentDepartment={teacherDeptName}
              currentDuty={selectedDuties.join(', ')}
            />
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700">
              {t('c.handover.HandoverEditor.54')}
            </Label>
            <Textarea
              placeholder={t('c.handover.HandoverEditor.55')}
              rows={3}
              value={generalGuide}
              onChange={e => setGeneralGuide(e.target.value)}
              className="text-xs bg-white border-slate-300 leading-relaxed"
            />
          </div>
        </CardContent>
      </Card>

      {/* 새 인계 항목 직접 추가 바 (기본 접힘 - 필요 시 펼쳐서 입력) */}
      <Card className="border border-indigo-100 bg-indigo-50/30 rounded-2xl shadow-2xs overflow-hidden">
        <CardHeader className={isManualAddOpen ? 'p-4 pb-2.5 border-b border-indigo-100' : 'p-3 px-4'}>
          <button
            type="button"
            onClick={() => setIsManualAddOpen(prev => !prev)}
            aria-expanded={isManualAddOpen}
            className="w-full flex items-center justify-between gap-2 text-left group cursor-pointer"
          >
            <CardTitle className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>{t('c.handover.HandoverEditor.56')}</span>
            </CardTitle>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-200 group-hover:bg-indigo-50 px-2.5 py-1 rounded-lg shadow-2xs shrink-0 transition-colors">
              <span>{isManualAddOpen ? t('c.teacher.homeroom.seating.SeatingPraiseWidget.5') : t('c.handover.HandoverEditor.57')}</span>
              {isManualAddOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>
        </CardHeader>
        {isManualAddOpen && (
          <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="sm:col-span-2 space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.19')}</Label>
              <Input
                placeholder={t('c.handover.HandoverEditor.58')}
                value={newItemTitle}
                onChange={e => setNewItemTitle(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.21')}</Label>
              <Select value={newItemPeriod} onValueChange={setNewItemPeriod}>
                <SelectTrigger className="h-8 text-xs bg-white border-slate-300">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MANUAL_TIMING_OPTIONS.map(p => (
                    <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverEditor.59')}</Label>
              <Select value={newItemCategory} onValueChange={setNewItemCategory}>
                <SelectTrigger className="h-8 text-xs bg-white border-slate-300">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map(c => (
                    <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            {newItemPeriod === '월별' && (
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.22')}</Label>
                <Select value={newItemMonth} onValueChange={setNewItemMonth}>
                  <SelectTrigger className="h-8 text-xs bg-white border-slate-300">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MANUAL_MONTH_OPTIONS.map(m => (
                      <SelectItem key={m} value={m} className="text-xs">{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className={cn('space-y-1', newItemPeriod === '월별' ? 'sm:col-span-3' : 'sm:col-span-4')}>
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverEditor.60')}</Label>
              <Input
                placeholder={t('c.handover.HandoverEditor.61')}
                value={newItemFolderUrl}
                onChange={e => setNewItemFolderUrl(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverEditor.62')}</Label>
            <Input
              placeholder={t('c.handover.HandoverEditor.63')}
              value={newItemSummary}
              onChange={e => setNewItemSummary(e.target.value)}
              className="h-8 text-xs bg-white border-slate-300"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAddedInDutyTemplate}
                onChange={e => setIncludeAddedInDutyTemplate(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                {t('c.handover.HandoverEditor.64')}{selectedDuties[0] || t('c.handover.HandoverEditor.66')}{t('c.handover.HandoverEditor.65')}
              </span>
            </label>
            <Button
              type="button"
              size="sm"
              onClick={handleAddItem}
              className="h-8 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white w-full sm:w-auto"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              {t('c.handover.HandoverEditor.67')}
            </Button>
          </div>
          </CardContent>
        )}
      </Card>

      {/* 시기별 인수인계 타임라인 목록 */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-xs sm:text-sm text-slate-800">
              {t('c.handover.HandoverEditor.68', { length: items.length })}
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dismissedSystemTaskKeys.length > 0 && (status === 'DRAFT' || status === 'REJECTED') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRestoreDismissed}
                className="h-7 text-[11px] font-bold text-indigo-700 border-indigo-200 hover:bg-indigo-50 px-2 gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('c.handover.HandoverEditor.69', { length: dismissedSystemTaskKeys.length })}</span>
              </Button>
            )}
            <span className="text-[11px] text-slate-500 font-medium">
              {t('c.handover.HandoverEditor.70')}
            </span>
          </div>
        </div>

        <HandoverDutyTemplateBar
          selectedDuties={selectedDuties}
          dutyTimelineTemplates={dutyTimelineTemplates}
          items={items}
          isEditable={status === 'DRAFT' || status === 'REJECTED'}
          onSyncNow={handleSyncCurrentTimelineToTemplate}
          onResetToDefault={handleResetDutyTemplates}
        />

        {items.length === 0 ? (
          <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-600">{t('c.handover.HandoverDirectEditDialog.26')}</p>
            <p className="text-[11px] text-slate-400">
              {t('c.handover.HandoverEditor.71')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedItems.map(group => {
              if (group.items.length === 0) return null;
              return (
                <div key={group.period} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-slate-100 text-slate-800 font-bold text-[11px] border-slate-300">
                      {group.period}
                    </Badge>
                    <span className="text-[11px] text-slate-400 font-medium">{t('c.handover.HandoverEditor.72', { length: group.items.length })}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {group.items.map(item => (
                      <HandoverTimelineItemCard
                        key={item.id}
                        item={item}
                        isEditing={editingItemId === item.id}
                        onStartEdit={(it) => setEditingItemId(it.id)}
                        onCancelEdit={() => setEditingItemId(null)}
                        onSaveEdit={handleSaveEditItem}
                        onRemove={handleRemoveItem}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {otherItems.length > 0 && (
              <div className="space-y-2">
                <Badge variant="outline" className="bg-slate-100 text-slate-800 font-bold text-[11px]">{t('c.handover.HandoverEditor.73')}</Badge>
                <div className="grid grid-cols-1 gap-2">
                  {otherItems.map(item => (
                    <HandoverTimelineItemCard
                      key={item.id}
                      item={item}
                      isEditing={editingItemId === item.id}
                      showPeriodBadgeInMeta={true}
                      onStartEdit={(it) => setEditingItemId(it.id)}
                      onCancelEdit={() => setEditingItemId(null)}
                      onSaveEdit={handleSaveEditItem}
                      onRemove={handleRemoveItem}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 하단 저장 및 제출 액션 바 */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
        <div className="text-xs text-slate-500">
          {status === 'SUBMITTED_WAITING_ACADEMIC_HEAD' && (
            <span className="text-sky-700 font-bold flex items-center gap-1">
              {t('c.handover.HandoverEditor.74')}
            </span>
          )}
          {status === 'READY_FOR_VP_APPROVAL' && (
            <span className="text-purple-700 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> {' '}{t('c.handover.HandoverEditor.75')}
            </span>
          )}
          {status === 'REVISION_REQUESTED' && (
            <span className="text-orange-700 font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {' '}{t('c.handover.HandoverEditor.76')}
            </span>
          )}
          {status === 'REJECTED' && (
            <span className="text-rose-700 font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {' '}{t('c.handover.HandoverEditor.77')}
            </span>
          )}
          {status === 'SUBMITTED_WAITING_SUCCESSOR' && (
            <span className="text-amber-700 font-bold flex items-center gap-1">
              {t('c.handover.HandoverEditor.78')}
            </span>
          )}
          {status === 'ASSIGNED_TO_SUCCESSOR' && (
            <span className="text-blue-700 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> {' '}{t('c.handover.HandoverEditor.79')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={handleSaveDraft}
            disabled={isSaving || isSubmitting}
            className="h-10 text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100 flex-1 sm:flex-none gap-1.5"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{t('c.handover.fixture.FixtureHandoverEditor.31')}</span>
          </Button>

          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving || isSubmitting}
            className="h-10 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex-1 sm:flex-none gap-1.5 shadow-xs"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{t('c.handover.HandoverEditor.80')}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
