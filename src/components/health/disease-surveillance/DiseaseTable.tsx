'use client';

import React from 'react';
import { 
  Activity, 
  RefreshCw, 
  Pencil, 
  Trash2, 
  FileCheck,
  Camera 
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DiseaseRecord, normalizeDiseaseCategory } from '@/lib/services/healthService';
import { COMMON_DISEASES, CATEGORY_BADGE_STYLES } from './types';
import { useTranslation } from '@/hooks/use-translation';

interface DiseaseTableProps {
  records: DiseaseRecord[];
  loading: boolean;
  periodLabel: string;
  schoolLevel: 'elementary' | 'secondary' | 'staff';
  onOpenEditDisease: (record: DiseaseRecord) => void;
  onQuickStatusChange: (record: DiseaseRecord, nextStatus: 'isolated' | 'recovered' | 'observing') => void;
  onToggleCertificate?: (record: DiseaseRecord) => void;
  onOpenCertificateDialog?: (record: DiseaseRecord) => void;
  onDelete: (record: DiseaseRecord) => void;
}

export function DiseaseTable({
  records,
  loading,
  periodLabel,
  schoolLevel,
  onOpenEditDisease,
  onQuickStatusChange,
  onToggleCertificate,
  onOpenCertificateDialog,
  onDelete,
}: DiseaseTableProps) {
  const { t } = useTranslation();
  const isStaff = schoolLevel === 'staff';

  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs">
      <div className="overflow-x-auto w-full">
        <Table className="min-w-[1250px] w-full">
          <TableHeader className="bg-slate-50">
            <TableRow className="text-xs whitespace-nowrap">
              <TableHead className="w-12 text-center whitespace-nowrap">No</TableHead>
              <TableHead className="w-24 text-center font-bold whitespace-nowrap">
                {isStaff ? t('c.teacher.disease.StaffDiseaseForm.31') : t('c.health.disease_surveillance.DiseaseTable.1')}
              </TableHead>
              <TableHead className="w-24 text-center font-bold whitespace-nowrap">
                {isStaff ? t('ui.header.position') : t('c.health.disease_surveillance.DiseaseTable.2')}
              </TableHead>
              <TableHead className="w-32 font-bold whitespace-nowrap">
                {isStaff ? t('c.health.disease_surveillance.DiseaseTable.3') : t('c.health.disease_surveillance.DiseaseTable.4')}
              </TableHead>
              <TableHead className="w-16 text-center whitespace-nowrap">{t('student.gender')}</TableHead>
              <TableHead className="w-52 font-bold whitespace-nowrap">{t('c.teacher.disease.StaffDiseaseHistory.6')}</TableHead>
              <TableHead className="w-48 text-center whitespace-nowrap">
                {isStaff ? t('c.teacher.disease.StaffDiseaseHistory.7') : t('c.health.disease_surveillance.DiseaseTable.5')}
              </TableHead>
              <TableHead className="w-16 text-center whitespace-nowrap">{t('teacher_page.group_leader_management.days')}</TableHead>
              <TableHead className="w-28 text-center whitespace-nowrap">{t('teacher_page.status')}</TableHead>
              <TableHead className="w-20 text-center whitespace-nowrap">{t('c.teacher.disease.StaffDiseaseHistory.8')}</TableHead>
              <TableHead className="min-w-[180px] whitespace-nowrap">{t('c.teacher.disease.StaffDiseaseHistory.9')}</TableHead>
              <TableHead className="w-28 text-center whitespace-nowrap">{t('c.health.disease_surveillance.DiseaseTable.6')}</TableHead>
              <TableHead className="w-24 text-center whitespace-nowrap">{t('c.document_form.155')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={13} className="text-center py-12 text-muted-foreground text-xs">
                  <RefreshCw className="w-5 h-5 mx-auto animate-spin text-slate-400 mb-2" />
                  {t('c.health.disease_surveillance.DiseaseTable.7', { periodLabel })}
                </TableCell>
              </TableRow>
            ) : records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={13} className="text-center py-14 text-muted-foreground">
                  <Activity className="w-9 h-9 mx-auto text-slate-300 mb-2" />
                  <p className="font-bold text-sm text-slate-700">
                    {periodLabel} {isStaff ? t('ui.role.교직원') : schoolLevel === 'elementary' ? t('c.health.disease_surveillance.DiseaseTable.9') : t('c.health.disease_surveillance.DiseaseTable.10')}{t('c.health.disease_surveillance.DiseaseTable.8')}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {isStaff ? (
                      t('c.health.disease_surveillance.DiseaseTable.11')
                    ) : (
                      t('c.health.disease_surveillance.DiseaseTable.12')
                    )}
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              records.map((r, index) => {
                const category = normalizeDiseaseCategory(r.diseaseCategory, r.diseaseName);
                const catStyle = CATEGORY_BADGE_STYLES[category] || CATEGORY_BADGE_STYLES['단순질병'];
                const isCurrentlyIsolated = r.status === 'isolated';

                return (
                  <TableRow key={`${r.id}_${r.diagnosedAt || ''}_${index}`} className="text-xs hover:bg-slate-50/80 transition-colors">
                    <TableCell className="text-center text-slate-500 font-medium whitespace-nowrap">
                      {index + 1}
                    </TableCell>
                    {/* 학반 / 소속부서 */}
                    <TableCell className="text-center font-black text-slate-900 bg-slate-50/50 whitespace-nowrap">
                      {isStaff ? (
                        <Badge variant="outline" className="font-extrabold text-slate-800 bg-white border-slate-300 whitespace-nowrap inline-block">
                          {r.staffDepartment || t('ui.role.교직원')}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="font-extrabold text-slate-800 bg-white border-slate-300 whitespace-nowrap inline-block">
                          {r.grade}-{r.classNum}
                        </Badge>
                      )}
                    </TableCell>
                    {/* 담임명 / 직책 */}
                    <TableCell className="text-center font-bold text-slate-700 whitespace-nowrap">
                      {isStaff ? (r.staffPosition || '-') : (r.homeroomTeacherName || t('p.parents.35'))}
                    </TableCell>
                    {/* 학생 성명 (번호) / 교직원명 */}
                    <TableCell className="font-black text-slate-900 whitespace-nowrap">
                      <span>{r.studentName}</span>
                      {!isStaff && r.studentNum && (
                        <span className="text-[11px] text-slate-400 ml-1 font-semibold whitespace-nowrap">
                          {t('c.health.disease_surveillance.DiseaseTable.13', { studentNum: r.studentNum })}
                        </span>
                      )}
                    </TableCell>
                    {/* 성별 */}
                    <TableCell className="text-center text-slate-600 font-medium whitespace-nowrap">
                      {r.gender || '-'}
                    </TableCell>
                    {/* 병명 (질병명) & 질병 형태 배지 */}
                    <TableCell className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5 group whitespace-nowrap">
                        {/* 1. 질병 형태 배지 (감염병/단순질병/식중독 색상 분리) */}
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold px-1.5 py-0 shrink-0 whitespace-nowrap ${catStyle.badge}`}
                          title={t('c.health.disease_surveillance.DiseaseTable.14', { category })}
                        >
                          {category}
                        </Badge>
                        {/* 2. 구체적 병명 배지 */}
                        <Badge
                          variant="outline"
                          onClick={() => onOpenEditDisease(r)}
                          className={`text-[11px] font-bold px-2 py-0.5 cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-all shrink-0 whitespace-nowrap ${catStyle.badge}`}
                          title={t('c.health.disease_surveillance.DiseaseTable.15')}
                        >
                          {r.diseaseName}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => onOpenEditDisease(r)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-indigo-50 shrink-0"
                          title={t('c.health.disease_surveillance.DiseaseTable.16')}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </TableCell>
                    {/* 결석(격리) 기간 */}
                    <TableCell className="text-center font-medium text-slate-700 whitespace-nowrap">
                      <span className="text-[11px] font-semibold text-slate-700 whitespace-nowrap inline-block">
                        {r.isolationStartDate || r.diagnosedAt} ~ {r.isolationEndDate || '-'}
                      </span>
                    </TableCell>
                    {/* 일수 */}
                    <TableCell className="text-center font-bold text-slate-800 whitespace-nowrap">
                      {t('c.teacher.disease.StaffDiseaseHistory.13', { v: r.totalDays || 1 })}
                    </TableCell>
                    {/* 상태 */}
                    <TableCell className="text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenEditDisease(r)}
                        className="group inline-flex items-center gap-1 focus:outline-none"
                        title={t('c.health.disease_surveillance.DiseaseTable.17')}
                      >
                        {isCurrentlyIsolated ? (
                          <Badge className="bg-rose-600 text-white hover:bg-rose-700 text-[10px] font-black animate-pulse whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-rose-400">
                            {isStaff ? t('c.health.disease_surveillance.DiseaseTable.18') : t('c.health.disease_surveillance.DiseaseTable.19')}
                          </Badge>
                        ) : r.status === 'recovered' ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] font-bold whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-emerald-400">
                            {isStaff ? t('c.health.disease_surveillance.DiseaseTable.20') : t('c.health.disease_surveillance.DiseaseTable.21')}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 text-[10px] font-bold whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-amber-400">
                            {t('c.health.disease_surveillance.DiseaseEditDialog.23')}
                          </Badge>
                        )}
                        <Pencil className="w-2.5 h-2.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    </TableCell>
                    {/* 소견서 */}
                    <TableCell className="text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-1">
                        {r.medicalCertificateUrl ? (
                          <button
                            type="button"
                            onClick={() => onOpenCertificateDialog && onOpenCertificateDialog(r)}
                            className="focus:outline-none"
                            title={t('c.health.disease_surveillance.DiseaseTable.22')}
                          >
                            <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-300 text-[10px] font-bold whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-sky-400">
                              <FileCheck className="w-3 h-3 mr-0.5" />
                              {t('c.health.disease_surveillance.DiseaseTable.23')}
                            </Badge>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => (onToggleCertificate ? onToggleCertificate(r) : onOpenEditDisease(r))}
                              className="focus:outline-none"
                              title={t('c.health.disease_surveillance.DiseaseTable.24')}
                            >
                              {r.medicalCertificateSubmitted ? (
                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-300 text-[10px] font-bold whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-indigo-400">
                                  <FileCheck className="w-3 h-3 mr-0.5" />
                                  {t('c.health.disease_surveillance.DiseaseTable.25')}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-slate-50 text-slate-400 border-slate-200 text-[10px] font-medium whitespace-nowrap inline-flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-slate-300 hover:text-slate-700">
                                  {t('c.teacher.disease.StaffDiseaseHistory.20')}
                                </Badge>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenCertificateDialog && onOpenCertificateDialog(r)}
                              className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded transition-colors"
                              title={t('c.health.disease_surveillance.DiseaseTable.26')}
                            >
                              <Camera className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </TableCell>
                    {/* 증상 및 비고 */}
                    <TableCell className="max-w-[220px]">
                      <div className="truncate text-slate-700 font-medium break-keep" title={r.symptoms}>
                        {r.symptoms || '-'}
                      </div>
                      {r.notes && (
                        <div className="truncate text-[10px] text-slate-400 break-keep" title={r.notes}>
                          ※ {r.notes}
                        </div>
                      )}
                    </TableCell>
                    {/* 출처 */}
                    <TableCell className="text-center whitespace-nowrap">
                      {r.source === 'staff_self' ? (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0.5 h-4 bg-teal-50 text-teal-700 border-teal-200 whitespace-nowrap inline-flex items-center justify-center font-semibold">
                          {t('c.health.disease_surveillance.DiseaseTable.27')}
                        </Badge>
                      ) : r.notes?.includes('출석부') ? (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0.5 h-4 bg-purple-50 text-purple-700 border-purple-200 whitespace-nowrap inline-flex items-center justify-center font-semibold">
                          {t('c.health.disease_surveillance.DiseaseTable.28')}
                        </Badge>
                      ) : r.source === 'absence_doc' ? (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0.5 h-4 bg-sky-50 text-sky-700 border-sky-200 whitespace-nowrap inline-flex items-center justify-center font-semibold">
                          {t('c.health.disease_surveillance.DiseaseTable.29')}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0.5 h-4 bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap inline-flex items-center justify-center font-semibold">
                          {t('c.health.disease_surveillance.DiseaseTable.30')}
                        </Badge>
                      )}
                    </TableCell>
                    {/* 관리 */}
                    <TableCell className="text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                        {isCurrentlyIsolated ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onQuickStatusChange(r, 'recovered')}
                            className="h-6 px-1.5 text-[10px] font-bold text-emerald-700 border-emerald-300 hover:bg-emerald-50 whitespace-nowrap"
                            title={isStaff ? t('c.health.disease_surveillance.DiseaseTable.31') : t('c.health.disease_surveillance.DiseaseTable.32')}
                          >
                            {isStaff ? t('c.health.disease_surveillance.DiseaseTable.33') : t('c.health.disease_surveillance.DiseaseTable.34')}
                          </Button>
                        ) : r.status === 'recovered' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onQuickStatusChange(r, 'isolated')}
                            className="h-6 px-1.5 text-[10px] font-bold text-rose-700 border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                            title={isStaff ? t('c.health.disease_surveillance.DiseaseTable.35') : t('c.health.disease_surveillance.DiseaseTable.36')}
                          >
                            {isStaff ? t('c.health.disease_surveillance.DiseaseTable.18') : t('c.health.disease_surveillance.DiseaseTable.19')}
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onQuickStatusChange(r, 'isolated')}
                              className="h-6 px-1.5 text-[10px] font-bold text-rose-700 border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                              title={isStaff ? t('c.health.disease_surveillance.DiseaseTable.35') : t('c.health.disease_surveillance.DiseaseTable.36')}
                            >
                              {isStaff ? t('c.health.disease_surveillance.DiseaseTable.18') : t('c.health.disease_surveillance.DiseaseTable.19')}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onQuickStatusChange(r, 'recovered')}
                              className="h-6 px-1.5 text-[10px] font-bold text-emerald-700 border-emerald-300 hover:bg-emerald-50 whitespace-nowrap"
                              title={isStaff ? t('c.health.disease_surveillance.DiseaseTable.38') : t('c.health.disease_surveillance.DiseaseTable.39')}
                            >
                              {t('c.health.disease_surveillance.DiseaseTable.37')}
                            </Button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenEditDisease(r)}
                          className="h-6 w-6 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 shrink-0"
                          title={t('c.health.disease_surveillance.DiseaseTable.40')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete(r)}
                          className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                          title={t('delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
