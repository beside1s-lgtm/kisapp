'use client';

import React from 'react';
import { Activity, Building2, ShieldAlert, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { DiseaseStats } from './types';
import { useTranslation } from '@/hooks/use-translation';

interface DiseaseStatsCardsProps {
  stats: DiseaseStats;
  isAnnualMode: boolean;
  selectedMonth: string;
  schoolLevel: 'elementary' | 'secondary' | 'staff';
}

export function DiseaseStatsCards({
  stats,
  isAnnualMode,
  selectedMonth,
  schoolLevel,
}: DiseaseStatsCardsProps) {
  const { t } = useTranslation();
  const isStaff = schoolLevel === 'staff';

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="bg-gradient-to-br from-rose-50 to-rose-100/50 border border-rose-200 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-rose-700">
            {isStaff 
              ? (isAnnualMode ? t('c.health.disease_surveillance.DiseaseStatsCards.1') : t('c.health.disease_surveillance.DiseaseStatsCards.2', { selectedMonth }))
              : (isAnnualMode ? t('c.health.disease_surveillance.DiseaseStatsCards.3') : t('c.health.disease_surveillance.DiseaseStatsCards.4', { selectedMonth }))}
          </span>
          <Activity className="w-4 h-4 text-rose-600" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-rose-900">{stats.totalCount}</span>
          <span className="text-xs text-rose-600 font-semibold">{t('afterschool.teacher.person_count')}</span>
        </div>
        <p className="text-[11px] text-rose-600 mt-1">
          {isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.5') : (schoolLevel === 'elementary' ? t('c.health.disease_surveillance.DiseaseStatsCards.6') : t('c.health.disease_surveillance.DiseaseStatsCards.7')) + t('c.health.disease_surveillance.DiseaseStatsCards.8')}
        </p>
      </div>

      <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 border border-blue-200 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-blue-700">{isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.9') : t('c.health.disease_surveillance.DiseaseStatsCards.10')}</span>
          <Building2 className="w-4 h-4 text-blue-600" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-blue-900">{stats.classCount}</span>
          <span className="text-xs text-blue-600 font-semibold">{isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.11') : t('c.health.disease_surveillance.DiseaseStatsCards.12')}</span>
        </div>
        <p className="text-[11px] text-blue-600 mt-1">{isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.13') : t('c.health.disease_surveillance.DiseaseStatsCards.14')}</p>
      </div>

      <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 border border-amber-200 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-amber-700">{isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.15') : t('c.health.disease_surveillance.DiseaseStatsCards.16')}</span>
          <ShieldAlert className="w-4 h-4 text-amber-600" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-amber-900">{stats.isolatedCount}</span>
          <span className="text-xs text-amber-600 font-semibold">{t('afterschool.teacher.person_count')}</span>
        </div>
        <p className="text-[11px] text-amber-600 mt-1">{isStaff ? t('c.health.disease_surveillance.DiseaseStatsCards.17') : t('c.health.disease_surveillance.DiseaseStatsCards.18')}</p>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">{t('c.health.disease_surveillance.DiseaseStatsCards.19')}</span>
          <Stethoscope className="w-4 h-4 text-slate-500" />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {stats.topDiseases.length > 0 ? (
            stats.topDiseases.map(([dName, cnt]) => (
              <Badge key={dName} variant="outline" className="text-[10px] font-bold bg-white text-slate-700 border-slate-200">
                {dName} <span className="text-rose-600 ml-1">{cnt}</span>
              </Badge>
            ))
          ) : (
            <span className="text-xs text-slate-400">{t('c.health.disease_surveillance.DiseaseStatsCards.20')}</span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 mt-1">{t('c.health.disease_surveillance.DiseaseStatsCards.21')}</p>
      </div>
    </div>
  );
}
