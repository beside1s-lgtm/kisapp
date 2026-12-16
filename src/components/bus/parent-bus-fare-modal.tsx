'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { onLatestActiveBillsUpdate, getBusFareBills, findStudentBill, confirmStudentBusFareBill } from '@/lib/kisbus/fareBills';
import type { BusFareBill } from '@/lib/kisbus/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
    FileSpreadsheet, CheckCircle2, Calendar, MapPin, DollarSign, Users, 
    Sparkles, AlertCircle, Info, Receipt, ChevronRight, X
} from 'lucide-react';
import { cn } from '@/lib/kisbus/utils';
import { useTranslation } from '@/hooks/use-translation';

export function ParentBusFareModal() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const [bill, setBill] = useState<BusFareBill | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeQuarterId, setActiveQuarterId] = useState<string | null>(null);

  // 최신 발행된 활성 청구서 포인터 실시간 감지
  useEffect(() => {
    const unsub = onLatestActiveBillsUpdate((data) => {
      if (data?.activeQuarterId) {
        setActiveQuarterId(data.activeQuarterId);
      }
    });
    return () => unsub();
  }, []);

  // 활성 분기 청구서 데이터 로드 및 현재 로그인 학부모 자녀 매칭
  useEffect(() => {
    if (!activeQuarterId) return;

    // 자녀 식별 정보
    const studentName = profile?.studentName || '';
    const grade = profile?.studentGrade || '';
    const studentClass = profile?.studentClass || '';
    const contact = profile?.phoneNumber || user?.phoneNumber || '';

    if (!studentName && !contact) return;

    getBusFareBills(activeQuarterId).then((store) => {
      if (!store || !store.bills || store.bills.length === 0) return;

      const matchedBill = findStudentBill(store.bills, {
        studentName,
        grade,
        studentClass,
        contact
      });

      if (matchedBill && matchedBill.isRiding) {
        setBill(matchedBill);

        // 이미 로컬스토리지에서 확인했는지 검사
        const storageKey = `kisbus_bill_confirmed_${matchedBill.id}_${matchedBill.issuedAt}`;
        const isLocallyConfirmed = typeof window !== 'undefined' && localStorage.getItem(storageKey) === 'true';

        if (!isLocallyConfirmed && !matchedBill.isConfirmed) {
          setIsOpen(true);
        }
      }
    }).catch(err => {
      console.error("Failed to load parent bus fare bill:", err);
    });
  }, [activeQuarterId, profile, user]);

  const handleConfirmBill = async () => {
    if (!bill) return;

    // 로컬스토리지에 확인 기록 저장
    const storageKey = `kisbus_bill_confirmed_${bill.id}_${bill.issuedAt}`;
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, 'true');
    }

    setIsOpen(false);

    // Firestore에 확인 기록 비동기 저장
    try {
      await confirmStudentBusFareBill(bill.quarterId, bill.studentId);
    } catch (err) {
      console.error("Failed to confirm bill on server:", err);
    }
  };

  if (!bill) return null;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-lg max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl shadow-2xl border-indigo-200">
        {/* 상단 헤더 배너 */}
        <DialogHeader className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-slate-900 text-white p-5 pb-4 shrink-0 text-left">
          <div className="flex items-center justify-between">
            <Badge className="bg-blue-500/40 text-blue-100 border-blue-400/50 text-[11px] font-bold px-2 py-0.5">
              {t('c.bus.parent_bus_fare_modal.1')}
            </Badge>
            <span className="text-[11px] text-indigo-200">
              {t('c.bus.parent_bus_fare_modal.2', { v: new Date(bill.issuedAt).toLocaleDateString() })}
            </span>
          </div>
          <DialogTitle className="text-lg sm:text-xl font-black text-white mt-1 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-indigo-300" />
            {t('c.bus.parent_bus_fare_modal.3', { quarterName: bill.quarterName })}
          </DialogTitle>
          <DialogDescription className="text-xs text-indigo-200 mt-0.5">
            <b>{bill.studentName}</b> {' '}{t('c.bus.parent_bus_fare_modal.4')}{bill.grade ? t('c.bus.parent_bus_fare_modal.7', { grade: bill.grade, studentClass: bill.studentClass }) : t('c.bus.parent_bus_fare_modal.8')}{t('c.bus.parent_bus_fare_modal.5')}{' '} <b>{t('c.bus.parent_bus_fare_modal.9')}</b> {' '}{t('c.bus.parent_bus_fare_modal.6')}
          </DialogDescription>
        </DialogHeader>

        {/* 본문 산출 내역 5단계 상세 설명 */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
          {/* 1. 최종 청구 금액 강조 카드 */}
          <div className="bg-gradient-to-br from-indigo-50 via-slate-50 to-blue-50/50 p-4 rounded-xl border border-indigo-200/90 text-center space-y-1 shadow-xs">
            <div className="text-[11px] text-indigo-900 font-bold">{t('c.bus.parent_bus_fare_modal.10')}</div>
            <div className="text-2xl sm:text-3xl font-black text-indigo-700 tracking-tight">
              {bill.finalQuarterFare.toLocaleString()} <span className="text-sm font-extrabold text-indigo-950">{bill.currency}</span>
            </div>
            <div className="text-[10px] text-slate-500 font-medium pt-0.5">
              {t('c.bus.parent_bus_fare_modal.11')}
            </div>
          </div>


          {/* 2. 산출 내역 단계별 분석 카드 */}
          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-2xs">
            <div className="p-2.5 bg-slate-50/80 font-bold text-[11px] text-slate-800 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t('c.bus.parent_bus_fare_modal.12')}</span>
            </div>

            {/* 1단계: 기간 및 적용 등교일수 */}
            <div className="p-3 space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  {t('c.bus.parent_bus_fare_modal.13')}
                </span>
                <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 font-extrabold text-xs">
                  {t('c.bus.parent_bus_fare_modal.14', { finalQuarterDays: bill.finalQuarterDays })}
                </Badge>
              </div>
              <div className="text-[11px] text-slate-600 pl-5 leading-relaxed">
                {t('c.bus.parent_bus_fare_modal.15', { quarterPeriod: bill.quarterPeriod, baseQuarterDays: bill.baseQuarterDays })}
                {bill.excludedDays > 0 && (
                  <div className="text-rose-600 font-bold pt-0.5">
                    {t('c.bus.parent_bus_fare_modal.16', { excludedDays: bill.excludedDays })}{bill.gradeExceptionReason || t('c.bus.parent_bus_fare_modal.17')})
                  </div>
                )}
              </div>
            </div>

            {/* 2단계: 목적지 및 일일 요금 */}
            <div className="p-3 space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  {t('c.bus.parent_bus_fare_modal.18')}
                </span>
                <span className="text-xs font-extrabold text-slate-900">
                  {t('c.bus.parent_bus_fare_modal.19', { v: bill.totalDailyFare.toLocaleString(), currency: bill.currency })}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 pl-5 leading-relaxed">
                {t('c.bus.parent_bus_fare_modal.20')}{' '} <b>{bill.destinationName}</b> ({bill.zone})
                <div>{t('c.bus.parent_bus_fare_modal.21', { v: bill.baseDailyFare.toLocaleString(), currency: bill.currency })}</div>
                {bill.isSmallGroup && bill.smallGroupSurcharge > 0 && (
                  <div className="text-rose-600 font-semibold pt-0.5">
                    {t('c.bus.parent_bus_fare_modal.22', { v: bill.smallGroupSurcharge.toLocaleString(), currency: bill.currency, destinationRiderCount: bill.destinationRiderCount })}
                  </div>
                )}
              </div>
            </div>

            {/* 3단계: 기본 분기 요금 */}
            <div className="p-3 flex items-center justify-between bg-slate-50/50">
              <span className="font-semibold text-slate-700 pl-5">
                {t('c.bus.parent_bus_fare_modal.23', { v: bill.totalDailyFare.toLocaleString(), finalQuarterDays: bill.finalQuarterDays })}
              </span>
              <span className="font-bold text-slate-800">
                {bill.subtotalFare.toLocaleString()} {bill.currency}
              </span>
            </div>

            {/* 4단계: 형제/자매 복수 탑승 할인 */}
            <div className="p-3 space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-500" />
                  {t('c.bus.parent_bus_fare_modal.24')}
                </span>
                {bill.isSiblingDiscounted ? (
                  <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 font-extrabold text-xs">
                    {t('c.bus.parent_bus_fare_modal.25', { discountRate: bill.discountRate })}
                  </Badge>
                ) : (
                  <span className="text-slate-400 font-normal">{t('c.bus.parent_bus_fare_modal.26')}</span>
                )}
              </div>
              {bill.isSiblingDiscounted && (
                <div className="text-[11px] text-amber-800 pl-5 font-medium flex justify-between pt-0.5">
                  <span>{t('c.bus.parent_bus_fare_modal.27')}</span>
                  <span className="font-bold text-rose-600">-{bill.discountAmount.toLocaleString()} {bill.currency}</span>
                </div>
              )}
            </div>

            {/* 5단계: 관리자 개별 조정 (있는 경우) */}
            {bill.isAdjusted && bill.adjustmentAmount !== 0 && (
              <div className="p-3 space-y-1 bg-amber-50/40">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span className="flex items-center gap-1.5 text-amber-900">
                    <Info className="w-3.5 h-3.5 text-amber-600" />
                    {t('c.bus.parent_bus_fare_modal.28')}
                  </span>
                  <span className={cn("font-bold", bill.adjustmentAmount > 0 ? "text-indigo-700" : "text-rose-600")}>
                    {bill.adjustmentAmount > 0 ? `+${bill.adjustmentAmount.toLocaleString()}` : bill.adjustmentAmount.toLocaleString()} {bill.currency}
                  </span>
                </div>
                {bill.adjustmentReason && (
                  <div className="text-[11px] text-amber-900 pl-5">
                    {t('c.bus.parent_bus_fare_modal.29', { adjustmentReason: bill.adjustmentReason })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ℹ️ 방학 / 토요 방과후 버스비 분리 안내 박스 */}
          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-500 leading-relaxed">
            💡 <b>{t('c.bus.parent_bus_fare_modal.32')}</b> {' '}{t('c.bus.parent_bus_fare_modal.30')}{' '} <b>{t('c.bus.parent_bus_fare_modal.33')}</b>{t('c.bus.parent_bus_fare_modal.31')}
          </div>
        </div>

        {/* 하단 확인 버튼 */}
        <DialogFooter className="p-4 bg-slate-50 border-t flex flex-row items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-slate-500 font-medium">
            {t('c.bus.parent_bus_fare_modal.34')}
          </div>
          <Button
            type="button"
            onClick={handleConfirmBill}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-9 px-5 rounded-xl shadow-xs cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            {t('c.bus.parent_bus_fare_modal.35')}
          </Button>
        </DialogFooter>

      </DialogContent>
    </Dialog>
  );
}
