'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CalendarCheck,
  CheckCircle2,
  AlertTriangle,
  Printer,
  RefreshCw,
  Plus,
  FileCheck2,
  Users,
  ShieldAlert,
  CheckCheck,
  UploadCloud,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import type { SchoolFacility, MonthlyInspectionRecord } from '@/lib/safety/types';
import {
  getSchoolFacilities,
  getMonthlyInspections,
  getTeacherPendingInspections,
  batchCompleteAllInspections,
} from '@/lib/services/safetyService';
import { MonthlyInspectionPopupModal } from './MonthlyInspectionPopupModal';
import { InspectionGridTable } from './InspectionGridTable';
import { UninspectedStatusCard } from './UninspectedStatusCard';
import { openSafetyInspectionPrintWindow, saveSafetyInspectionToGoogleDrive } from './InspectionPrintModal';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { useTranslation } from '@/hooks/use-translation';

export function InspectionOverviewTab() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { toast } = useToast();

  // 기본 연월: 현재 연월 ('2026-10', '2026-11' 등)
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>(() => format(new Date(), 'yyyy-MM'));
  const [facilities, setFacilities] = useState<SchoolFacility[]>([]);
  const [records, setRecords] = useState<MonthlyInspectionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isBatchCompleting, setIsBatchCompleting] = useState(false);
  const [isSavingDrive, setIsSavingDrive] = useState(false);

  // 모달 제어 상태
  const [isPopupModalOpen, setIsPopupModalOpen] = useState(false);

  // 내 담당 미점검 시설
  const [myPendingFacilities, setMyPendingFacilities] = useState<SchoolFacility[]>([]);

  // 데이터 로드
  const loadData = useCallback(async () => {
    try {
      const [facList, recordList] = await Promise.all([
        getSchoolFacilities(),
        getMonthlyInspections(selectedYearMonth),
      ]);
      setFacilities(facList);
      setRecords(recordList);

      // 본인 미점검 시설 확인
      const pendingRes = await getTeacherPendingInspections(
        user?.email || undefined,
        profile?.name || user?.displayName || undefined,
        selectedYearMonth
      );
      setMyPendingFacilities(pendingRes.pendingFacilities);
    } catch (e) {
      console.error('Failed to load safety inspection data:', e);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedYearMonth, user?.email, profile?.name, user?.displayName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  // 통계 계산
  const stats = useMemo(() => {
    const activeFacilities = facilities.filter(f => f.isActive);
    const totalCount = activeFacilities.length;
    const recordMap: Record<string, MonthlyInspectionRecord> = {};
    records.forEach(r => {
      recordMap[r.facilityId] = r;
    });

    const completedCount = activeFacilities.filter(f => recordMap[f.id]?.isCompleted).length;
    const uninspectedCount = totalCount - completedCount;
    const issueCount = records.filter(r => r.needsFacilityTeamFix).length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    return {
      totalCount,
      completedCount,
      uninspectedCount,
      issueCount,
      completionRate,
    };
  }, [facilities, records]);

  const monthDisplay = parseInt(selectedYearMonth.split('-')[1], 10);
  const inspectorName = profile?.name || user?.displayName || '안전지도교사';
  const inspectorEmail = user?.email || 'safety@kshcm.net';

  // 상단 툴바 일괄 점검 완료
  const handleBatchCompleteAll = async () => {
    if (stats.uninspectedCount === 0) {
      toast({ title: t('notice'), description: t('c.safety.inspection.InspectionOverviewTab.2') });
      return;
    }

    if (
      !confirm(
        t('c.safety.inspection.InspectionOverviewTab.3', { monthDisplay, uninspectedCount: stats.uninspectedCount })
      )
    ) {
      return;
    }

    setIsBatchCompleting(true);
    try {
      const res = await batchCompleteAllInspections(selectedYearMonth, inspectorName, inspectorEmail);
      toast({
        title: t('c.safety.inspection.InspectionOverviewTab.4'),
        description: t('c.safety.inspection.InspectionOverviewTab.5', { monthDisplay, completedCount: res.completedCount }),
      });
      loadData();
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.safety.inspection.InspectionOverviewTab.6'), description: e.message });
    } finally {
      setIsBatchCompleting(false);
    }
  };

  // Google Drive에 인쇄 서식 그대로 A4 가로 PDF 다이렉트 저장
  const handleSaveToDrive = async () => {
    setIsSavingDrive(true);
    try {
      const res = await saveSafetyInspectionToGoogleDrive(
        facilities,
        records,
        selectedYearMonth,
        'all'
      );

      if (!res.success) {
        throw new Error(res.error || t('c.safety.inspection.InspectionOverviewTab.7'));
      }

      toast({
        title: t('c.batch_document_print_modal.10'),
        description: t('c.safety.inspection.InspectionOverviewTab.8', { monthDisplay }),
        action: res.webViewLink ? (
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7 gap-1"
            onClick={() => window.open(res.webViewLink, '_blank')}
          >
            {t('c.document_form.DriveFilingHandoverCard.7')}{' '} <ExternalLink className="w-3 h-3" />
          </Button>
        ) : undefined,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.safety.inspection.InspectionOverviewTab.9'),
        description: err.message || t('c.batch_document_print_modal.13'),
      });
    } finally {
      setIsSavingDrive(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. 상단 컨트롤 바: 연월 선택 및 액션 버튼들 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                {t('c.safety.inspection.InspectionOverviewTab.10')}
              </h3>
              <Badge variant="outline" className="text-[10px] font-bold text-amber-800 bg-amber-50 border-amber-200">
                {t('c.safety.inspection.InspectionOverviewTab.11')}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              {t('c.safety.inspection.InspectionOverviewTab.12')}
            </p>
          </div>
        </div>

        {/* 연월 선택기 및 액션 버튼 */}
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={selectedYearMonth} onValueChange={setSelectedYearMonth}>
            <SelectTrigger className="w-[125px] h-8 text-xs font-bold bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2026-12">{t('c.safety.inspection.InspectionOverviewTab.13')}</SelectItem>
              <SelectItem value="2026-11">{t('c.safety.inspection.InspectionOverviewTab.14')}</SelectItem>
              <SelectItem value="2026-10">{t('c.safety.inspection.InspectionOverviewTab.15')}</SelectItem>
              <SelectItem value="2026-09">{t('c.safety.inspection.InspectionOverviewTab.16')}</SelectItem>
              <SelectItem value="2026-08">{t('c.safety.inspection.InspectionOverviewTab.17')}</SelectItem>
              <SelectItem value="2026-07">{t('c.safety.inspection.InspectionOverviewTab.18')}</SelectItem>
              <SelectItem value="2026-06">{t('c.safety.inspection.InspectionOverviewTab.19')}</SelectItem>
              <SelectItem value="2026-05">{t('c.safety.inspection.InspectionOverviewTab.20')}</SelectItem>
              <SelectItem value="2026-04">{t('c.safety.inspection.InspectionOverviewTab.21')}</SelectItem>
              <SelectItem value="2026-03">{t('c.safety.inspection.InspectionOverviewTab.22')}</SelectItem>
            </SelectContent>
          </Select>

          {stats.uninspectedCount > 0 && (
            <Button
              size="sm"
              onClick={handleBatchCompleteAll}
              disabled={isBatchCompleting}
              className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
              title={t('c.safety.inspection.InspectionOverviewTab.23')}
            >
              <CheckCheck className="w-3.5 h-3.5 mr-1" />
              {isBatchCompleting ? t('processing') : t('c.safety.inspection.InspectionOverviewTab.4')}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveToDrive}
            disabled={isSavingDrive}
            className="h-8 text-xs font-bold text-emerald-800 bg-white hover:bg-emerald-50 border-emerald-300 shadow-2xs"
            title={t('c.safety.inspection.InspectionOverviewTab.24')}
          >
            {isSavingDrive ? (
              <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin text-emerald-600" />
            ) : (
              <UploadCloud className="w-3.5 h-3.5 mr-1 text-emerald-600" />
            )}
            <span>{t('c.safety.inspection.InspectionOverviewTab.25')}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => openSafetyInspectionPrintWindow(facilities, records, selectedYearMonth)}
            className="h-8 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border-slate-200"
            title={t('c.safety.inspection.InspectionOverviewTab.27')}
          >
            <Printer className="w-3.5 h-3.5 mr-1" />
            {t('c.safety.inspection.InspectionOverviewTab.26')}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="h-8 text-xs text-slate-500 hover:text-slate-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-600' : ''}`} />
          </Button>
        </div>
      </div>

      {/* 2. 4대 핵심 요약 카드 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <Card className="border border-slate-200 bg-white shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-slate-500">{t('c.safety.inspection.InspectionOverviewTab.28')}</span>
            <div className="text-lg sm:text-xl font-black text-slate-900">
              {stats.totalCount} <span className="text-xs font-normal text-slate-500">{t('c.safety.inspection.InspectionOverviewTab.29')}</span>
            </div>
            <p className="text-[10px] text-slate-400">{t('c.safety.inspection.InspectionOverviewTab.30')}</p>
          </CardContent>
        </Card>

        <Card className="border border-emerald-200 bg-emerald-50/30 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-emerald-800">{t('c.safety.inspection.InspectionOverviewTab.31')}</span>
            <div className="text-lg sm:text-xl font-black text-emerald-700 flex items-baseline gap-1.5">
              <span>{stats.completedCount}</span>
              <span className="text-xs font-bold text-emerald-600">({stats.completionRate}%)</span>
            </div>
            <p className="text-[10px] text-emerald-600">{t('c.safety.inspection.InspectionOverviewTab.32')}</p>
          </CardContent>
        </Card>

        <Card className={`border shadow-2xs ${stats.uninspectedCount > 0 ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'}`}>
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-rose-800">{t('c.safety.inspection.InspectionOverviewTab.33')}</span>
            <div className="text-lg sm:text-xl font-black text-rose-600">
              {stats.uninspectedCount} <span className="text-xs font-normal text-slate-500">{t('c.safety.inspection.InspectionOverviewTab.29')}</span>
            </div>
            <p className="text-[10px] text-rose-500">{t('c.safety.inspection.InspectionOverviewTab.34')}</p>
          </CardContent>
        </Card>

        <Card className="border border-amber-200 bg-amber-50/30 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] font-bold text-amber-800">{t('c.safety.inspection.InspectionOverviewTab.35')}</span>
            <div className="text-lg sm:text-xl font-black text-amber-700">
              {stats.issueCount} <span className="text-xs font-normal text-slate-500">{t('p.registry.31')}</span>
            </div>
            <p className="text-[10px] text-amber-600">{t('c.safety.inspection.InspectionOverviewTab.36')}</p>
          </CardContent>
        </Card>
      </div>

      {/* 3. 내 담당 미점검 시설 바로 점검 배너 (로그인 교사가 담당 시설이 있을 때) */}
      {myPendingFacilities.length > 0 && (
        <div className="bg-amber-500 text-white p-3 sm:p-4 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-black flex items-center gap-2">
                <span>{t('c.safety.inspection.InspectionOverviewTab.37', { monthDisplay })}</span>
                <Badge className="bg-white text-amber-900 font-bold text-[10px]">
                  {t('c.safety.inspection.InspectionOverviewTab.38', { length: myPendingFacilities.length })}
                </Badge>
              </div>
              <p className="text-xs text-amber-100 mt-0.5">
                {t('c.safety.inspection.InspectionOverviewTab.39')}{' '} {myPendingFacilities.map(f => f.fullName || f.name).join(', ')}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setIsPopupModalOpen(true)}
            className="bg-white text-amber-900 hover:bg-amber-50 font-bold text-xs h-9 px-4 shrink-0 shadow-xs"
          >
            {t('c.safety.inspection.InspectionOverviewTab.40')}
          </Button>
        </div>
      )}

      {/* 4. 미점검 교사 및 시설 현황 추적 카드 */}
      <UninspectedStatusCard
        facilities={facilities}
        records={records}
        yearMonth={selectedYearMonth}
        onDataUpdated={loadData}
      />

      {/* 5. 학교 실제 서식 종합 점검표 그리드 */}
      <InspectionGridTable
        facilities={facilities}
        records={records}
        yearMonth={selectedYearMonth}
      />

      {/* 6. 모달 다이얼로그들 */}
      {myPendingFacilities.length > 0 && (
        <MonthlyInspectionPopupModal
          open={isPopupModalOpen}
          onOpenChange={setIsPopupModalOpen}
          pendingFacilities={myPendingFacilities}
          yearMonth={selectedYearMonth}
          onSubmitted={loadData}
        />
      )}
    </div>
  );
}
