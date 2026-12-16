'use client';

import React, { useState, useMemo, useEffect } from 'react';
import type { 
  Course, 
  Enrollment, 
  Student, 
  AfterschoolFareBill, 
  StudentAfterschoolAdjustment 
} from '@/lib/afterschool/types';
import { 
  calculateAllStudentsAfterschoolFare, 
  issueAfterschoolBills, 
  getAfterschoolBills, 
  downloadAfterschoolFareExcel 
} from '@/lib/afterschool/fareBills';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { 
  Receipt, Send, Download, Edit3, Search, RefreshCw, CheckCircle2, Bus, BookOpen, Sparkles, DollarSign, Users, Info
} from 'lucide-react';
import { cn } from '@/lib/kisbus/utils';
import { useTranslation } from '@/hooks/use-translation';

interface AfterschoolBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  enrollments: Enrollment[];
  courses: Course[];
  studentsList?: Student[];
  destinations?: any[];
  saturdayBusFareSettings?: Record<string, number>;
  busFareSettings?: Record<string, number>;
  busFareCurrency?: string;
  teacherApplySettings?: any;
}

export function AfterschoolBillingModal({
  isOpen,
  onClose,
  enrollments,
  courses,
  studentsList = [],
  destinations = [],
  saturdayBusFareSettings,
  busFareSettings,
  busFareCurrency = 'VND',
  teacherApplySettings,
}: AfterschoolBillingModalProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const semesterId = useMemo(() => {
    return (teacherApplySettings as any)?.semesterId || 'sem_current';
  }, [teacherApplySettings]);

  const semesterName = useMemo(() => {
    return (teacherApplySettings as any)?.semester || '2026학년도 1학기 방과후학교';
  }, [teacherApplySettings]);

  // 학생별 개별 수정/조정 상태
  const [adjustments, setAdjustments] = useState<Record<string, StudentAfterschoolAdjustment>>({});
  const [lastIssuedAt, setLastIssuedAt] = useState<string | null>(null);
  const [isIssuing, setIsIssuing] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // 필터 및 검색 상태
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [busFilter, setBusFilter] = useState<'all' | 'riding' | 'none'>('all');

  // 개별 학생 수정 다이얼로그 상태
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<AfterschoolFareBill | null>(null);
  const [editCustomTotal, setEditCustomTotal] = useState('');
  const [editAdjAmount, setEditAdjAmount] = useState('');
  const [editAdjReason, setEditAdjReason] = useState('');
  const [editCustomBusFee, setEditCustomBusFee] = useState('');

  // 기존 발행 이력 로드
  useEffect(() => {
    if (semesterId) {
      getAfterschoolBills(semesterId).then((store) => {
        if (store?.issuedAt) {
          setLastIssuedAt(store.issuedAt);
        } else {
          setLastIssuedAt(null);
        }
      }).catch(() => setLastIssuedAt(null));
    }
  }, [semesterId]);

  // 전체 학생 수강료 및 버스비 계산
  const fareResult = useMemo(() => {
    return calculateAllStudentsAfterschoolFare({
      enrollments,
      courses,
      studentsList,
      destinations,
      saturdayBusFareSettings,
      busFareSettings,
      busFareCurrency,
      teacherApplySettings,
      adjustments,
      semesterId,
      semesterName,
    });
  }, [
    enrollments,
    courses,
    studentsList,
    destinations,
    saturdayBusFareSettings,
    busFareSettings,
    busFareCurrency,
    teacherApplySettings,
    adjustments,
    semesterId,
    semesterName,
  ]);

  // 학생별 개별 수정 모달 열기
  const handleOpenEditModal = (bill: AfterschoolFareBill) => {
    setEditingBill(bill);
    const existing = adjustments[bill.id.replace(`${semesterId}_`, '')];
    if (existing) {
      setEditCustomTotal(existing.customTotalFare !== undefined && existing.customTotalFare !== null ? String(existing.customTotalFare) : '');
      setEditAdjAmount(existing.adjustmentAmount !== undefined && existing.adjustmentAmount !== 0 ? String(existing.adjustmentAmount) : '');
      setEditAdjReason(existing.adjustmentReason || '');
      setEditCustomBusFee(existing.customBusFee !== undefined && existing.customBusFee !== null ? String(existing.customBusFee) : '');
    } else {
      setEditCustomTotal('');
      setEditAdjAmount('');
      setEditAdjReason('');
      setEditCustomBusFee('');
    }
    setIsEditModalOpen(true);
  };

  // 학생별 개별 수정 저장
  const handleSaveEdit = () => {
    if (!editingBill) return;
    const key = editingBill.id.replace(`${semesterId}_`, '');

    const hasCustomTotal = editCustomTotal.trim() !== '';
    const hasAdjAmount = editAdjAmount.trim() !== '' && parseInt(editAdjAmount, 10) !== 0;
    const hasCustomBus = editCustomBusFee.trim() !== '';
    const hasReason = editAdjReason.trim() !== '';

    if (hasCustomTotal || hasAdjAmount || hasCustomBus || hasReason) {
      setAdjustments((prev) => ({
        ...prev,
        [key]: {
          customTotalFare: hasCustomTotal ? Math.max(0, parseInt(editCustomTotal, 10) || 0) : null,
          adjustmentAmount: hasAdjAmount ? parseInt(editAdjAmount, 10) || 0 : 0,
          adjustmentReason: editAdjReason.trim() || undefined,
          customBusFee: hasCustomBus ? Math.max(0, parseInt(editCustomBusFee, 10) || 0) : null,
        },
      }));
    } else {
      setAdjustments((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }

    setIsEditModalOpen(false);
    toast({
      title: t('c.afterschool.teacher.AfterschoolBillingModal.2'),
      description: t('c.afterschool.teacher.AfterschoolBillingModal.3', { studentName: editingBill.studentName }),
    });
  };

  // 학생별 개별 수정 초기화
  const handleResetEdit = () => {
    if (!editingBill) return;
    const key = editingBill.id.replace(`${semesterId}_`, '');
    setAdjustments((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setIsEditModalOpen(false);
    toast({
      title: t('c.dashboard.major_tasks_modal.29'),
      description: t('c.afterschool.teacher.AfterschoolBillingModal.4', { studentName: editingBill.studentName }),
    });
  };

  // 학부모 서비스로 청구서 일괄 발송
  const handleIssueBills = async () => {
    if (fareResult.bills.length === 0) {
      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.5'), description: t('c.afterschool.teacher.AfterschoolBillingModal.6') });
      return;
    }

    setIsIssuing(true);
    try {
      await issueAfterschoolBills(semesterId, semesterName, fareResult.bills);
      const nowStr = new Date().toISOString();
      setLastIssuedAt(nowStr);

      toast({
        title: t('c.afterschool.teacher.AfterschoolBillingModal.7'),
        description: t('c.afterschool.teacher.AfterschoolBillingModal.8', { semesterName, length: fareResult.bills.length }),
      });
    } catch (err) {
      console.error('Failed to issue afterschool bills:', err);
      toast({
        variant: 'destructive',
        title: t('c.afterschool.teacher.AfterschoolBillingModal.9'),
        description: t('c.afterschool.teacher.AfterschoolBillingModal.10'),
      });
    } finally {
      setIsIssuing(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          {/* 상단 헤더 */}
          <DialogHeader className="p-5 pb-3 border-b bg-gradient-to-r from-purple-50/80 via-slate-50 to-indigo-50/50 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-purple-600" />
                  {t('c.afterschool.teacher.AfterschoolBillingModal.11', { semesterName })}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>{t('c.afterschool.teacher.AfterschoolBillingModal.12', { totalStudents: fareResult.summary.totalStudents, totalEnrollments: fareResult.summary.totalEnrollments })}</span>
                  {lastIssuedAt && (
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] py-0">
                      {t('c.afterschool.teacher.AfterschoolBillingModal.13', { v: new Date(lastIssuedAt).toLocaleDateString(), v2: new Date(lastIssuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}
                    </Badge>
                  )}
                </DialogDescription>
              </div>

              {/* 상단 액션 버튼 그룹 */}
              <div className="flex items-center gap-2 shrink-0">
                {/* 1. 학부모 서비스로 수강 확정 알림 일괄 발송 */}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isIssuing || fareResult.bills.length === 0}
                      className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs h-8 shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isIssuing ? t('c.afterschool.teacher.AfterschoolBillingModal.14') : t('c.afterschool.teacher.AfterschoolBillingModal.15')}</span>
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-base font-bold flex items-center gap-2">
                        <Send className="w-5 h-5 text-purple-600" />
                        {t('c.afterschool.teacher.AfterschoolBillingModal.16')}
                      </AlertDialogTitle>
                      <AlertDialogDescription asChild>
                        <div className="text-xs text-slate-600 space-y-2 pt-1">
                          <div>
                            <b>≪ {semesterName} ≫</b> {' '}{t('p.attendance_registry.3')}{' '} <b>{t('c.teacher.homeroom.tools.RandomPickerTab.12', { length: fareResult.bills.length })}</b>{t('c.afterschool.teacher.AfterschoolBillingModal.17')}{' '} <b>{t('c.afterschool.teacher.AfterschoolBillingModal.19')}</b>{t('c.afterschool.teacher.AfterschoolBillingModal.18')}
                          </div>
                          <div className="bg-slate-50 p-3 rounded-lg border text-[11px] text-slate-700 space-y-1">
                            <div>• <b>{t('c.afterschool.teacher.AfterschoolBillingModal.21')}</b> {' '}{t('c.afterschool.teacher.AfterschoolBillingModal.20')}</div>
                            <div>• <b>{t('c.afterschool.teacher.AfterschoolBillingModal.23')}</b> {' '}{t('c.afterschool.teacher.AfterschoolBillingModal.22')}</div>
                            <div>• <b>{t('teacher_course.th_tuition')}</b> {' '}{t('c.afterschool.teacher.AfterschoolBillingModal.24')}</div>
                            <div>• <b>{t('c.afterschool.teacher.AfterschoolBillingModal.26')}</b> {' '}{t('c.afterschool.teacher.AfterschoolBillingModal.25')}</div>
                          </div>
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleIssueBills}
                        className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs"
                      >
                        {t('c.afterschool.teacher.AfterschoolBillingModal.27')}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>


                {/* 2. 엑셀 다운로드 */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isExportingExcel || fareResult.bills.length === 0}
                  onClick={async () => {
                    setIsExportingExcel(true);
                    try {
                      await downloadAfterschoolFareExcel(fareResult.bills, semesterName, busFareCurrency);
                      toast({ title: t('c.teacher.homeroom.class_management.HomeworkArchiveView.16'), description: t('c.afterschool.teacher.AfterschoolBillingModal.28') });
                    } catch (err) {
                      toast({ variant: 'destructive', title: t('c.afterschool.teacher.AfterschoolBillingModal.29'), description: t('c.afterschool.teacher.AfterschoolBillingModal.30') });
                    } finally {
                      setIsExportingExcel(false);
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-8 shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 mr-1" />
                  {isExportingExcel ? t('c.afterschool.teacher.AfterschoolBillingModal.31') : t('c.afterschool.teacher.AfterschoolBillingModal.32')}
                </Button>
              </div>
            </div>

            {/* 상단 통계 배너 */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3">
              <div className="bg-white p-2 rounded-lg border text-center">
                <div className="text-[10px] text-slate-500 font-medium">{t('c.afterschool.teacher.AfterschoolBillingModal.33')}</div>
                <div className="text-sm font-extrabold text-purple-700">{t('c.afterschool.teacher.AfterschoolBillingModal.34', { totalStudents: fareResult.summary.totalStudents })}</div>
              </div>
              <div className="bg-white p-2 rounded-lg border text-center">
                <div className="text-[10px] text-slate-500 font-medium">{t('c.afterschool.teacher.AfterschoolBillingModal.35')}</div>
                <div className="text-sm font-extrabold text-slate-800">{fareResult.summary.totalTuition.toLocaleString()}</div>
              </div>
              <div className="bg-white p-2 rounded-lg border text-center">
                <div className="text-[10px] text-slate-500 font-medium">{t('c.afterschool.teacher.AfterschoolBillingModal.36')}</div>
                <div className="text-sm font-extrabold text-slate-800">{(fareResult.summary.totalTextbook + fareResult.summary.totalMaterial).toLocaleString()}</div>
              </div>
              <div className="bg-white p-2 rounded-lg border text-center">
                <div className="text-[10px] text-slate-500 font-medium">{t('c.afterschool.teacher.AfterschoolBillingModal.37', { busRidingStudents: fareResult.summary.busRidingStudents })}</div>
                <div className="text-sm font-extrabold text-emerald-700">{fareResult.summary.totalBusFare.toLocaleString()}</div>
              </div>
              <div className="bg-purple-600 text-white p-2 rounded-lg text-center shadow-xs">
                <div className="text-[10px] text-purple-100 font-medium">{t('c.afterschool.teacher.AfterschoolBillingModal.38')}</div>
                <div className="text-sm font-extrabold truncate">
                  {fareResult.summary.grandTotal.toLocaleString()} {busFareCurrency}
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* 검색 및 필터 툴바 */}
          <div className="p-3 border-b bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder={t('c.afterschool.teacher.AfterschoolBillingModal.39')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 text-xs font-medium w-52 bg-white"
              />
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="h-8 text-xs font-bold border rounded-md px-2 bg-white text-slate-700"
              >
                <option value="all">{t('p.field_trip_registry.9')}</option>
                <option value="1">{t('c.afterschool.teacher.AfterschoolBillingModal.40')}</option>
                <option value="2">{t('c.afterschool.teacher.AfterschoolBillingModal.41')}</option>
                <option value="3">{t('c.afterschool.teacher.AfterschoolBillingModal.42')}</option>
                <option value="4">{t('c.afterschool.teacher.AfterschoolBillingModal.43')}</option>
                <option value="5">{t('c.afterschool.teacher.AfterschoolBillingModal.44')}</option>
                <option value="6">{t('c.afterschool.teacher.AfterschoolBillingModal.45')}</option>
              </select>
              <select
                value={busFilter}
                onChange={(e) => setBusFilter(e.target.value as any)}
                className="h-8 text-xs font-bold border rounded-md px-2 bg-white text-slate-700"
              >
                <option value="all">{t('c.afterschool.teacher.AfterschoolBillingModal.46')}</option>
                <option value="riding">{t('c.afterschool.teacher.AfterschoolBillingModal.47')}</option>
                <option value="none">{t('c.afterschool.teacher.AfterschoolBillingModal.48')}</option>
              </select>
            </div>
            <div className="text-[11px] text-slate-500 font-medium hidden sm:block">
              {t('c.afterschool.teacher.AfterschoolBillingModal.49')}{' '} <b>{t('c.afterschool.teacher.AfterschoolBillingModal.51')}</b> {' '}{t('c.afterschool.teacher.AfterschoolBillingModal.50')}
            </div>
          </div>

          {/* 청구서 테이블 */}
          <div className="flex-1 overflow-auto p-0">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 bg-slate-100 text-slate-700 font-bold border-b z-10">
                <tr>
                  <th className="p-2 text-center w-10">#</th>
                  <th className="p-2">{t('c.teacher.homeroom.class_management.MatrixTabContent.6')}</th>
                  <th className="p-2">{t('student.grade_class')}</th>
                  <th className="p-2">{t('c.afterschool.teacher.AfterschoolBillingModal.52')}</th>
                  <th className="p-2 text-right">{t('c.afterschool.teacher.AfterschoolBillingModal.53')}</th>
                  <th className="p-2 text-right">{t('c.afterschool.teacher.AfterschoolBillingModal.54')}</th>
                  <th className="p-2">{t('c.afterschool.teacher.AfterschoolBillingModal.55')}</th>
                  <th className="p-2 text-right">{t('c.afterschool.teacher.AfterschoolBillingModal.56')}</th>
                  <th className="p-2 text-right font-extrabold text-purple-700">{t('c.afterschool.teacher.AfterschoolBillingModal.57')}</th>
                  <th className="p-2 text-center w-16">{t('c.afterschool.teacher.AfterschoolBillingModal.58')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {(() => {
                  const filtered = fareResult.bills.filter((b) => {
                    if (gradeFilter !== 'all' && String(b.grade) !== gradeFilter) return false;
                    if (busFilter === 'riding' && !b.isBusRiding) return false;
                    if (busFilter === 'none' && b.isBusRiding) return false;
                    if (searchQuery.trim()) {
                      const q = searchQuery.trim().toLowerCase();
                      const matchName = b.studentName.toLowerCase().includes(q);
                      const matchPhone = (b.contact || '').includes(q) || (b.parentPhone || '').includes(q);
                      if (!matchName && !matchPhone) return false;
                    }
                    return true;
                  });

                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={10} className="text-center py-10 text-slate-400">
                          {t('c.afterschool.teacher.AfterschoolBillingModal.59')}
                        </td>
                      </tr>
                    );
                  }

                  return filtered.map((b, idx) => (
                    <tr key={b.id} className={cn("hover:bg-slate-50/80 transition", b.isAdjusted && "bg-amber-50/30")}>
                      <td className="p-2 text-center text-slate-400 text-[11px]">{idx + 1}</td>
                      <td className="p-2 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>{b.studentName}</span>
                          {b.isAdjusted && (
                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-[9px] px-1 py-0" title={b.adjustmentReason || t('c.afterschool.teacher.AfterschoolBillingModal.61')}>
                              {t('c.afterschool.teacher.AfterschoolBillingModal.60')}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="p-2 text-slate-600">{t('c.teacher.homeroom.transfer.TransferChecklistDialog.4', { grade: b.grade, classNum: b.classNum })}</td>
                      <td className="p-2">
                        <div className="space-y-0.5 max-w-xs">
                          {b.courses.map((c, i) => (
                            <div key={i} className="flex items-center gap-1 text-[11px] text-slate-700">
                              <span className="font-semibold truncate">• {c.courseTitle}</span>
                              {c.classDays && (
                                <span className="text-[9px] text-purple-600 bg-purple-50 px-1 rounded border border-purple-200 shrink-0">
                                  {c.classDays.join(',')}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="p-2 text-right text-slate-800 font-medium">
                        {b.tuitionSubtotal.toLocaleString()}
                      </td>
                      <td className="p-2 text-right text-slate-600">
                        {(b.textbookSubtotal + b.materialSubtotal).toLocaleString()}
                      </td>
                      <td className="p-2">
                        {b.isBusRiding ? (
                          <div className="space-y-0.5">
                            <div className="font-bold text-emerald-700 flex items-center gap-1">
                              <Bus className="w-3 h-3" />
                              <span>{b.busNo}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">{b.destinationName} ({b.zone})</div>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">{t('c.afterschool.teacher.AfterschoolBillingModal.62')}</span>
                        )}
                      </td>
                      <td className="p-2 text-right font-bold text-emerald-700">
                        {b.isBusRiding ? b.busFare.toLocaleString() : '-'}
                      </td>
                      <td className="p-2 text-right font-extrabold text-purple-700 text-xs">
                        <div>{b.finalTotalFare.toLocaleString()} {busFareCurrency}</div>
                        {b.isAdjusted && b.adjustmentAmount !== 0 && (
                          <div className="text-[10px] text-amber-700 font-normal">
                            ({b.adjustmentAmount && b.adjustmentAmount > 0 ? `+${b.adjustmentAmount.toLocaleString()}` : b.adjustmentAmount?.toLocaleString()})
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenEditModal(b)}
                          className="h-7 px-2 text-xs font-bold text-purple-700 hover:bg-purple-50 border border-purple-200 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 mr-1" /> {' '}{t('c.teacher.homeroom.class_management.HomeworkTabContent.26')}
                        </Button>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>

          {/* 하단 푸터 */}
          <DialogFooter className="p-3 border-t bg-slate-50 shrink-0 flex items-center justify-between">
            <div className="text-xs text-slate-500 font-medium">
              {t('c.afterschool.teacher.AfterschoolBillingModal.63', { totalStudents: fareResult.summary.totalStudents })}{' '} <b className="text-purple-700">{fareResult.summary.grandTotal.toLocaleString()} {busFareCurrency}</b>
            </div>
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">{t('close')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ✏️ 개별 학생 수강료 및 버스비 수정 다이얼로그 */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-purple-600" />
              {t('c.afterschool.teacher.AfterschoolBillingModal.64')}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {t('c.afterschool.teacher.AfterschoolBillingModal.65', { studentName: editingBill?.studentName, grade: editingBill?.grade, classNum: editingBill?.classNum })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* 기본 계산 요약 */}
            <div className="bg-slate-50 p-3 rounded-lg border space-y-1 text-slate-700">
              <div className="flex justify-between">
                <span>{t('c.afterschool.teacher.AfterschoolBillingModal.66', { length: editingBill?.courses.length })}</span>
                <span className="font-bold">{editingBill?.coursesTotalFee.toLocaleString()} {busFareCurrency}</span>
              </div>
              <div className="flex justify-between">
                <span>{t('c.afterschool.teacher.AfterschoolBillingModal.67')}{editingBill?.isBusRiding ? editingBill.busNo : t('teacher_page.status_not_boarded')}):</span>
                <span className="font-bold">{editingBill?.busFare.toLocaleString()} {busFareCurrency}</span>
              </div>
              <div className="flex justify-between text-purple-700 border-t pt-1 font-extrabold">
                <span>{t('c.afterschool.teacher.AfterschoolBillingModal.68')}</span>
                <span>{editingBill?.finalTotalFare.toLocaleString()} {busFareCurrency}</span>
              </div>
            </div>

            {/* 1. 가감 금액 */}
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AfterschoolBillingModal.69')}</Label>
              <div className="relative">
                <Input
                  type="number"
                  placeholder={t('c.afterschool.teacher.AfterschoolBillingModal.70')}
                  value={editAdjAmount}
                  onChange={(e) => setEditAdjAmount(e.target.value)}
                  className="h-8 text-xs font-bold pr-12 text-right"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  {busFareCurrency}
                </span>
              </div>
              <p className="text-[10px] text-slate-400">{t('c.afterschool.teacher.AfterschoolBillingModal.71')}</p>
            </div>

            {/* 2. 최종 청구 금액 직접 오버라이드 */}
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AfterschoolBillingModal.72')}</Label>
              <div className="relative">
                <Input
                  type="number"
                  placeholder={t('c.afterschool.teacher.AfterschoolBillingModal.73')}
                  value={editCustomTotal}
                  onChange={(e) => setEditCustomTotal(e.target.value)}
                  className="h-8 text-xs font-bold pr-12 text-right bg-amber-50/40 border-amber-200"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  {busFareCurrency}
                </span>
              </div>
            </div>

            {/* 3. 버스 요금 수동 오버라이드 */}
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AfterschoolBillingModal.74')}</Label>
              <div className="relative">
                <Input
                  type="number"
                  placeholder={t('c.afterschool.teacher.AfterschoolBillingModal.75', { v: editingBill?.busFare.toLocaleString(), busFareCurrency })}
                  value={editCustomBusFee}
                  onChange={(e) => setEditCustomBusFee(e.target.value)}
                  className="h-8 text-xs font-bold pr-12 text-right"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  {busFareCurrency}
                </span>
              </div>
            </div>

            {/* 4. 사유 입력 */}
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.afterschool.teacher.AfterschoolBillingModal.76')}</Label>
              <Input
                placeholder={t('c.afterschool.teacher.AfterschoolBillingModal.77')}
                value={editAdjReason}
                onChange={(e) => setEditAdjReason(e.target.value)}
                className="h-8 text-xs font-medium"
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between pt-2 border-t">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetEdit}
              className="text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 mr-1" /> {' '}{t('c.dashboard.major_tasks_modal.29')}
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsEditModalOpen(false)}>{t('cancel')}</Button>
              <Button
                size="sm"
                onClick={handleSaveEdit}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs cursor-pointer"
              >
                {t('c.afterschool.teacher.AfterschoolBillingModal.78')}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
