'use client';

import React, { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertCircle, CheckCircle2, Clock, Mail, Bell, UserX, FileCheck2, CheckCheck, UploadCloud, ExternalLink, Loader2, Printer } from 'lucide-react';
import type { SchoolFacility, MonthlyInspectionRecord } from '@/lib/safety/types';
import { proxyCompleteTeacherInspections, batchCompleteAllInspections } from '@/lib/services/safetyService';
import { getTeacherSignaturesDirectory } from '@/lib/services/userService';
import { getGoogleDriveConfig, saveGoogleDriveConfig } from '@/lib/services/settingsService';
import { openSafetyInspectionPrintWindow, saveSafetyInspectionToGoogleDrive } from './InspectionPrintModal';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { sendMessengerPopup } from '@/lib/services/messengerService';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

interface UninspectedStatusCardProps {
  facilities: SchoolFacility[];
  records: MonthlyInspectionRecord[];
  yearMonth: string;
  onDataUpdated?: () => void;
}

export function UninspectedStatusCard({
  facilities,
  records,
  yearMonth,
  onDataUpdated,
}: UninspectedStatusCardProps) {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [lastArchivedUrl, setLastArchivedUrl] = useState<string | null>(null);

  const inspectorName = profile?.name || user?.displayName || '안전지도교사';
  const inspectorEmail = user?.email || 'safety@kshcm.net';

  const recordMap = useMemo(() => {
    const map: Record<string, MonthlyInspectionRecord> = {};
    records.forEach(r => {
      map[r.facilityId] = r;
    });
    return map;
  }, [records]);

  // 미점검 시설 목록
  const uninspectedFacilities = useMemo(() => {
    return facilities.filter(f => f.isActive && !recordMap[f.id]?.isCompleted);
  }, [facilities, recordMap]);

  // 미점검 교사 목록 (중복 제거 및 facilityIds 포함)
  const uninspectedTeachers = useMemo(() => {
    const teacherMap: Record<
      string,
      { name: string; email?: string; facilities: string[]; facilityIds: string[] }
    > = {};
    uninspectedFacilities.forEach(f => {
      const name = f.assignedTeacherName || '미지정';
      if (!teacherMap[name]) {
        teacherMap[name] = {
          name,
          email: f.assignedTeacherEmail,
          facilities: [],
          facilityIds: [],
        };
      }
      teacherMap[name].facilities.push(f.fullName || f.name);
      teacherMap[name].facilityIds.push(f.id);
    });
    return Object.values(teacherMap);
  }, [uninspectedFacilities]);

  const monthDisplay = parseInt(yearMonth.split('-')[1], 10);

  // 미점검 교사에게 KIS 메신저 팝업으로 독려 알림 발송
  const sendSafetyReminders = async (targets: { name: string; email?: string; facilities: string[] }[]) => {
    const withEmail = targets.filter(t => t.email);
    const noEmail = targets.filter(t => !t.email).map(t => t.name);
    await Promise.all(
      withEmail.map(t =>
        sendMessengerPopup([t.email!], {
          title: `[안전점검] ${monthDisplay}월 안전점검을 완료해 주세요`,
          body: `${t.name} 선생님, ${monthDisplay}월 담당 시설 안전점검이 아직 완료되지 않았습니다.\n대상:${t.facilities.join(', ')}`,
          link: '/teacher/safety',
          fromEmail: inspectorEmail,
          fromName: inspectorName,
          source: 'safety_reminder',
        })
      )
    );
    return { sent: withEmail.length, noEmail };
  };

  const handleSendReminder = async (teacher: { name: string; email?: string; facilities: string[] }) => {
    try {
      const { sent, noEmail } = await sendSafetyReminders([teacher]);
      toast(
        sent
          ? { title: t('c.safety.inspection.UninspectedStatusCard.3'), description: t('c.safety.inspection.UninspectedStatusCard.4', { name: teacher.name, monthDisplay, v: teacher.facilities.join(', ') }) }
          : { variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.5'), description: t('c.safety.inspection.UninspectedStatusCard.5', { noEmail: noEmail.join(', ') }) }
      );
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.safety.inspection.UninspectedStatusCard.6'), description: e?.message || String(e) });
    }
  };

  const handleSendAllReminders = async () => {
    try {
      const { sent, noEmail } = await sendSafetyReminders(uninspectedTeachers);
      toast({
        title: t('c.safety.inspection.UninspectedStatusCard.7'),
        description: t('c.safety.inspection.UninspectedStatusCard.8', { sent, monthDisplay }) +
          (noEmail.length ? t('c.safety.inspection.UninspectedStatusCard.9', { noEmail: noEmail.join(', ') }) : ''),
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.safety.inspection.UninspectedStatusCard.6'), description: e?.message || String(e) });
    }
  };

  // 대리 점검 처리
  const handleProxyComplete = async (
    teacherName: string,
    teacherEmail: string,
    facilityIds: string[],
    facilityNames: string[]
  ) => {
    if (
      !confirm(
        t('c.safety.inspection.UninspectedStatusCard.10', { teacherName, facilityNames: facilityNames.join(', ') })
      )
    ) {
      return;
    }

    setIsProcessing(true);
    try {
      const res = await proxyCompleteTeacherInspections(
        teacherName,
        teacherEmail,
        facilityIds,
        yearMonth,
        inspectorName,
        inspectorEmail
      );
      toast({
        title: t('c.safety.inspection.UninspectedStatusCard.11'),
        description: t('c.safety.inspection.UninspectedStatusCard.12', { teacherName, completedCount: res.completedCount }),
      });
      onDataUpdated?.();
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.safety.inspection.UninspectedStatusCard.13'), description: e.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // 일괄 점검 완료 처리
  const handleBatchCompleteAll = async () => {
    if (
      !confirm(
        t('c.safety.inspection.UninspectedStatusCard.14', { monthDisplay, length: uninspectedFacilities.length })
      )
    ) {
      return;
    }

    setIsProcessing(true);
    try {
      const res = await batchCompleteAllInspections(yearMonth, inspectorName, inspectorEmail);
      toast({
        title: t('c.safety.inspection.UninspectedStatusCard.15'),
        description: t('c.safety.inspection.UninspectedStatusCard.16', { monthDisplay, completedCount: res.completedCount }),
      });
      onDataUpdated?.();
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('c.safety.inspection.UninspectedStatusCard.17'), description: e.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // 구글 드라이브 07_안전점검표 폴더로 인쇄 출력물 그대로 PDF 저장 (백엔드 문서 생성 0%)
  const handleSaveToDrive = async () => {
    setIsArchiving(true);
    try {
      const res = await saveSafetyInspectionToGoogleDrive(
        facilities,
        records,
        yearMonth,
        'all',
        (msg) => {
          console.log('[SaveSafetyToDrive]', msg);
        }
      );

      if (!res.success) {
        throw new Error(res.error || '드라이브 저장에 실패했습니다.');
      }

      setLastArchivedUrl(res.webViewLink || null);
      toast({
        title: t('c.batch_document_print_modal.10'),
        description: t('c.safety.inspection.UninspectedStatusCard.18', { monthDisplay }),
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
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: t('c.safety.inspection.InspectionOverviewTab.9'),
        description: e.message || t('c.batch_document_print_modal.13'),
      });
    } finally {
      setIsArchiving(false);
    }
  };

  if (uninspectedFacilities.length === 0) {
    return (
      <Card className="border border-emerald-200 bg-emerald-50/50 shadow-2xs">
        <CardContent className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-emerald-900">
                {t('c.safety.inspection.UninspectedStatusCard.19', { monthDisplay, length: facilities.length })}
              </h4>
              <p className="text-xs text-emerald-700 mt-0.5">
                {t('c.safety.inspection.UninspectedStatusCard.20')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isArchiving}
              onClick={handleSaveToDrive}
              className="h-8 text-xs font-bold text-emerald-800 border-emerald-300 bg-white hover:bg-emerald-100 shadow-2xs gap-1.5"
              title={t('c.safety.inspection.UninspectedStatusCard.21')}
            >
              {isArchiving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  {t('c.teacher.inspection.InspectionForm.26')}
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4 text-emerald-600" />
                  {t('c.safety.inspection.UninspectedStatusCard.22')}
                </>
              )}
            </Button>
            {lastArchivedUrl && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => window.open(lastArchivedUrl, '_blank')}
                className="h-8 text-xs font-bold text-emerald-700 hover:bg-emerald-100 gap-1 px-2"
                title={t('c.safety.inspection.UninspectedStatusCard.23')}
              >
                <span>{t('c.document_form.DriveFilingHandoverCard.7')}</span>
                <ExternalLink className="w-3 h-3" />
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => openSafetyInspectionPrintWindow(facilities, records, yearMonth)}
              className="h-8 text-xs font-bold text-slate-700 border-slate-300 bg-white hover:bg-slate-100 shadow-2xs gap-1 px-2.5"
              title={t('c.safety.inspection.UninspectedStatusCard.25')}
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              {t('c.safety.inspection.UninspectedStatusCard.24')}
            </Button>
            <Badge className="bg-emerald-600 text-white font-bold text-xs">
              {t('c.safety.inspection.UninspectedStatusCard.26')}
            </Badge>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-rose-200 bg-rose-50/40 shadow-2xs">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-black text-rose-900 flex items-center gap-2">
                <span>{t('c.safety.inspection.UninspectedStatusCard.27', { monthDisplay })}</span>
                <Badge variant="outline" className="bg-rose-100 text-rose-800 border-rose-300 font-bold text-[10px]">
                  {t('c.safety.inspection.UninspectedStatusCard.28', { length: uninspectedFacilities.length, length2: uninspectedTeachers.length })}
                </Badge>
              </h4>
              <p className="text-xs text-rose-700 mt-0.5">
                {t('c.safety.inspection.UninspectedStatusCard.29')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSendAllReminders}
              className="h-8 text-xs font-bold text-rose-700 border-rose-200 bg-white hover:bg-rose-50"
            >
              <Bell className="w-3.5 h-3.5 mr-1" />
              {t('c.safety.inspection.UninspectedStatusCard.30')}
            </Button>
            <Button
              size="sm"
              onClick={handleBatchCompleteAll}
              disabled={isProcessing}
              className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
              title={t('c.safety.inspection.UninspectedStatusCard.31')}
            >
              <CheckCheck className="w-3.5 h-3.5 mr-1" />
              {isProcessing ? t('processing') : t('c.safety.inspection.InspectionOverviewTab.4')}
            </Button>
          </div>
        </div>

        {/* 미점검 교사 칩 목록 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
          {uninspectedTeachers.map(t => (
            <div
              key={t.name}
              className="bg-white border border-rose-200/80 rounded-xl p-2.5 flex items-center justify-between shadow-2xs hover:border-rose-300 transition-colors"
            >
              <div className="space-y-0.5 min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-slate-800">{t.name}</span>
                  {t.name === '미지정' ? (
                    <Badge variant="destructive" className="text-[9px] px-1 py-0">{i18n.t('c.safety.inspection.UninspectedStatusCard.32')}</Badge>
                  ) : (
                    <span className="text-[10px] text-slate-400 truncate">{t.email}</span>
                  )}
                </div>
                <div className="text-[11px] text-rose-600 font-medium truncate" title={t.facilities.join(', ')}>
                  {i18n.t('c.afterschool.teacher.AdminPanel.158', { v: t.facilities.join(', ') })}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {t.name !== '미지정' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSendReminder(t)}
                    className="h-7 text-[10px] font-bold text-rose-700 border-rose-200 hover:bg-rose-50 px-2"
                  >
                    {i18n.t('c.safety.inspection.UninspectedStatusCard.33')}
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() => handleProxyComplete(t.name, t.email || '', t.facilityIds, t.facilities)}
                  disabled={isProcessing}
                  className="h-7 text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white px-2 shadow-2xs"
                  title={i18n.t('c.safety.inspection.UninspectedStatusCard.35')}
                >
                  <FileCheck2 className="w-3 h-3 mr-0.5" />
                  {i18n.t('c.safety.inspection.UninspectedStatusCard.34')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
