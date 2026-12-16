'use client';

import React, { useRef } from 'react';
import { format } from 'date-fns';
import { ArrowRight, CheckCircle2, Loader2, Camera, FileImage, X, FileText, ExternalLink } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { compressCertificateImage } from '@/lib/imageResize';
import { AbsenceDiseaseSelector } from '@/components/health/disease-surveillance/AbsenceDiseaseSelector';
import { AbsenceEvidenceGuide } from '@/components/absence/AbsenceEvidenceGuide';
import { getAbsenceGuidance } from '@/lib/absence/absenceGuidance';
import { DiseaseCategoryType } from '@/components/health/disease-surveillance/types';
import { openFileInNewTab } from '@/lib/utils';

/**
 * "대리작성" 탭의 본문(교외체험학습 신청서 / 결석계 서식 + 제출 버튼).
 *
 * teacher/homeroom/page.tsx의 TabsContent value="proxy" 블록을 그대로
 * 옮긴 것으로, 상태/제출 로직은 전부 부모(page.tsx)에 남아 있고
 * 이 컴포넌트는 순수하게 마크업만 담당한다 (동작 변경 없음).
 */
import type { Attachment } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

export interface HomeroomProxyApplyFormProps {
  docCategory: 'field-trip' | 'absence';
  isSubmitting: boolean;
  selectedStudentId: string;
  onSubmit: () => void;

  // 체험학습 신청서 폼
  ftStartDate: string;
  setFtStartDate: (value: string) => void;
  ftEndDate: string;
  setFtEndDate: (value: string) => void;
  ftTotalDays: number;
  ftType: string;
  setFtType: (value: string) => void;
  ftDestination: string;
  setFtDestination: (value: string) => void;
  ftCompanionName: string;
  setFtCompanionName: (value: string) => void;
  ftCompanionRelation: string;
  setFtCompanionRelation: (value: string) => void;
  ftPurpose: string;
  setFtPurpose: (value: string) => void;
  ftDetailedPlan: string;
  setFtDetailedPlan: (value: string) => void;

  // 결석계 폼
  absStartDate: string;
  setAbsStartDate: (value: string) => void;
  absEndDate: string;
  setAbsEndDate: (value: string) => void;
  absTotalDays: number;
  absType: '병결' | '미인정' | '기타' | '출석인정';
  setAbsType: (value: '병결' | '미인정' | '기타' | '출석인정') => void;
  absReason: string;
  setAbsReason: (value: string) => void;
  absDiseaseCategory?: DiseaseCategoryType;
  setAbsDiseaseCategory?: (value: DiseaseCategoryType) => void;
  absDiseaseName?: string;
  setAbsDiseaseName?: (value: string) => void;
  teacherConfirmMethod: '전화/문자' | '학부모 내교' | '가정방문' | '기타';
  setTeacherConfirmMethod: (value: '전화/문자' | '학부모 내교' | '가정방문' | '기타') => void;
  teacherConfirmationContent?: string;
  setTeacherConfirmationContent?: (value: string) => void;

  // 문서 작성일 (서식 하단 날짜 — 결석계는 확인서 확인일시에도 동일 적용)
  applyDate?: string;
  setApplyDate?: (value: string) => void;

  // 법적 신청인(학부모) 정보
  parentName?: string;
  setParentName?: (value: string) => void;
  parentSignature?: string;

  // 소견서/진단서 사진
  medicalCertificateUrl?: string;
  medicalCertificateName?: string;
  onCertificateChange?: (url: string | null, fileName?: string) => void;
  attachments?: Attachment[];
  onAttachmentsChange?: (attachments: Attachment[]) => void;
}

export function HomeroomProxyApplyForm({
  docCategory,
  isSubmitting,
  selectedStudentId,
  onSubmit,
  applyDate,
  setApplyDate,
  parentName,
  setParentName,
  parentSignature,
  medicalCertificateUrl,
  medicalCertificateName,
  onCertificateChange,
  attachments,
  onAttachmentsChange,
  ftStartDate,
  setFtStartDate,
  ftEndDate,
  setFtEndDate,
  ftTotalDays,
  ftType,
  setFtType,
  ftDestination,
  setFtDestination,
  ftCompanionName,
  setFtCompanionName,
  ftCompanionRelation,
  setFtCompanionRelation,
  ftPurpose,
  setFtPurpose,
  ftDetailedPlan,
  setFtDetailedPlan,
  absStartDate,
  setAbsStartDate,
  absEndDate,
  setAbsEndDate,
  absTotalDays,
  absType,
  setAbsType,
  absReason,
  setAbsReason,
  absDiseaseCategory,
  setAbsDiseaseCategory,
  absDiseaseName,
  setAbsDiseaseName,
  teacherConfirmMethod,
  setTeacherConfirmMethod,
  teacherConfirmationContent = '결석 사유와 동일함을 확인합니다.',
  setTeacherConfirmationContent,
}: HomeroomProxyApplyFormProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 작성일은 오늘 이후(미래)로 지정할 수 없음
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // 통합 첨부파일 목록
  const currentAttachments: Attachment[] = attachments !== undefined
    ? attachments
    : medicalCertificateUrl
    ? [{ name: medicalCertificateName || '소견서_진단서.jpg', data: medicalCertificateUrl }]
    : [];

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const availableSlots = 5 - currentAttachments.length;
    if (availableSlots <= 0) {
      alert(t('c.parents_apply.AbsenceEditDialog.12'));
      return;
    }

    const filesToProcess = Array.from(files).slice(0, availableSlots);
    try {
      const newItems: Attachment[] = [];
      for (const file of filesToProcess) {
        const compressed = await compressCertificateImage(file);
        newItems.push({ name: file.name, data: compressed });
      }

      const merged = [...currentAttachments, ...newItems].slice(0, 5);
      if (onAttachmentsChange) {
        onAttachmentsChange(merged);
      }
      if (onCertificateChange && merged[0]) {
        onCertificateChange(merged[0].data, merged[0].name);
      }
    } catch (err: any) {
      alert(err.message || t('p.parents.history.4'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (index: number) => {
    const updated = currentAttachments.filter((_, i) => i !== index);
    if (onAttachmentsChange) {
      onAttachmentsChange(updated);
    }
    if (onCertificateChange) {
      if (updated.length > 0) {
        onCertificateChange(updated[0].data, updated[0].name);
      } else {
        onCertificateChange(null, '');
      }
    }
  };

  return (
    <>
      <Card className="flex-1 min-h-0 flex flex-col rounded-xl border border-slate-200/80 shadow-xs bg-white">
        <CardContent className="flex-1 min-h-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2">
          {/* 2-A. 체험학습 신청서 폼 */}
          {docCategory === 'field-trip' && (
            <div className="space-y-2 animate-in fade-in flex-1 flex flex-col justify-between min-h-0">
              {/* 시작일, 종료일 & 수업일수 뱃지 인라인 헤더 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] sm:text-xs font-bold text-slate-700">{t('c.teacher.homeroom.HomeroomProxyApplyForm.2')}{' '} <span className="text-red-500">*</span></Label>
                  <Badge variant="outline" className="bg-indigo-50/80 border-indigo-200 text-indigo-700 text-[10px] font-bold px-1.5 py-0">
                    {t('c.teacher.homeroom.HomeroomProxyApplyForm.3', { ftTotalDays })}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <DatePickerInput value={ftStartDate} onChange={setFtStartDate} placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.4')} title={t('c.teacher.homeroom.HomeroomProxyApplyForm.5')} />
                  <DatePickerInput value={ftEndDate} onChange={setFtEndDate} placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.6')} title={t('c.teacher.homeroom.HomeroomProxyApplyForm.7')} />
                </div>
              </div>

              {/* 학습 형태, 장소, 보호자, 관계 4개 입력칸 1줄 배치 */}
              <div className="grid grid-cols-4 gap-1 sm:gap-2">
                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold truncate block text-slate-600">{t('parents.apply.trip_type')}</Label>
                  <Select value={ftType} onValueChange={setFtType}>
                    <SelectTrigger className="h-7 sm:h-8 text-[11px] sm:text-xs bg-white px-1 sm:px-2 truncate">
                      <SelectValue placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.8')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="가족동반여행" className="text-xs">{t('parents.apply.trip_type_family')}</SelectItem>
                      <SelectItem value="친인척 방문" className="text-xs">{t('parents.apply.trip_type_relatives')}</SelectItem>
                      <SelectItem value="답사·견학 활동" className="text-xs">{t('c.teacher.homeroom.HomeroomProxyApplyForm.9')}</SelectItem>
                      <SelectItem value="체험활동" className="text-xs">{t('c.teacher.homeroom.HomeroomProxyApplyForm.10')}</SelectItem>
                      <SelectItem value="기타" className="text-xs">{t('ui.abroad_cat.기타')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold truncate block text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.11')}{' '} <span className="text-red-500">*</span></Label>
                  <Input
                    placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.12')}
                    value={ftDestination}
                    onChange={(e) => setFtDestination(e.target.value)}
                    className="h-7 sm:h-8 text-[11px] sm:text-xs bg-white px-1.5"
                  />
                </div>

                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold truncate block text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.13')}</Label>
                  <Input
                    placeholder={t('c.profile_modal.17')}
                    value={ftCompanionName}
                    onChange={(e) => setFtCompanionName(e.target.value)}
                    className="h-7 sm:h-8 text-[11px] sm:text-xs bg-white px-1.5"
                  />
                </div>

                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold truncate block text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.14')}</Label>
                  <Input
                    placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.15')}
                    value={ftCompanionRelation}
                    onChange={(e) => setFtCompanionRelation(e.target.value)}
                    className="h-7 sm:h-8 text-[11px] sm:text-xs bg-white px-1.5"
                  />
                </div>
              </div>

              {/* 목적 */}
              <div className="space-y-0.5">
                <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.16')}</Label>
                <Input
                  placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.17')}
                  value={ftPurpose}
                  onChange={(e) => setFtPurpose(e.target.value)}
                  className="h-7 sm:h-8 text-xs bg-white px-2"
                />
              </div>

              {/* 구체적 계획 */}
              <div className="space-y-0.5 flex-1 flex flex-col min-h-0">
                <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.18')}</Label>
                <Textarea
                  placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.19')}
                  value={ftDetailedPlan}
                  onChange={(e) => setFtDetailedPlan(e.target.value)}
                  rows={2}
                  className="text-xs bg-white resize-none flex-1 min-h-[56px]"
                />
              </div>
            </div>
          )}

          {/* 2-B. 결석계 폼 */}
          {docCategory === 'absence' && (
            <div className="space-y-2 animate-in fade-in flex-1 flex flex-col justify-between min-h-0">
              {/* 시작일, 종료일 & 결석일수 뱃지 인라인 헤더 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] sm:text-xs font-bold text-slate-700">{t('c.teacher.homeroom.HomeroomProxyApplyForm.20')}{' '} <span className="text-red-500">*</span></Label>
                  <Badge variant="outline" className="bg-rose-50/80 border-rose-200 text-rose-600 text-[10px] font-bold px-1.5 py-0">
                    {t('c.teacher.homeroom.HomeroomProxyApplyForm.21', { absTotalDays })}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <DatePickerInput value={absStartDate} onChange={setAbsStartDate} placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.4')} title={t('c.teacher.homeroom.HomeroomProxyApplyForm.22')} />
                  <DatePickerInput value={absEndDate} onChange={setAbsEndDate} placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.6')} title={t('c.teacher.homeroom.HomeroomProxyApplyForm.23')} />
                </div>
              </div>

              {/* 결석 종류, 담임 확인 방법 한 줄 나란히 배치 */}
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">{t('parents.apply.absence_type')}</Label>
                  <Select value={absType} onValueChange={(val) => setAbsType(val as any)}>
                    <SelectTrigger className="h-7 sm:h-8 text-xs bg-white px-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="병결" className="text-xs">{t('ui.absence_type.병결')}</SelectItem>
                      <SelectItem value="미인정" className="text-xs">{t('c.document_view.90')}</SelectItem>
                      <SelectItem value="기타" className="text-xs">{t('ui.abroad_cat.기타')}</SelectItem>
                      <SelectItem value="출석인정" className="text-xs">{t('c.document_view.91')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">{t('c.teacher.homeroom.HomeroomProxyApplyForm.24')}</Label>
                  <Select value={teacherConfirmMethod} onValueChange={(val) => setTeacherConfirmMethod(val as any)}>
                    <SelectTrigger className="h-7 sm:h-8 text-xs bg-white px-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="전화/문자" className="text-xs">{t('c.document_view.1')}</SelectItem>
                      <SelectItem value="학부모 내교" className="text-xs">{t('c.document_view.93')}</SelectItem>
                      <SelectItem value="가정방문" className="text-xs">{t('c.document_view.94')}</SelectItem>
                      <SelectItem value="기타" className="text-xs">{t('ui.abroad_cat.기타')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* 담임 확인 내용 (확인서 2번 항목) */}
              <div className="space-y-0.5">
                <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">
                  {t('c.teacher.homeroom.HomeroomProxyApplyForm.25')}{' '} <span className="text-slate-400 font-normal">{t('c.teacher.homeroom.HomeroomProxyApplyForm.26')}</span>
                </Label>
                <Input
                  value={teacherConfirmationContent}
                  onChange={(e) => setTeacherConfirmationContent?.(e.target.value)}
                  placeholder={t('c.document_view.96')}
                  className="h-7 sm:h-8 text-xs bg-white px-2.5"
                />
              </div>

              {/* 결석 사유 */}
              <div className="space-y-1 flex-1 flex flex-col min-h-0">
                <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">
                  {t('parents.apply.absence_reason')}{' '} <span className="text-red-500">*</span>
                  {absType === '병결' && (
                    <span className="text-[10px] font-normal text-indigo-600 ml-1.5">
                      {t('c.teacher.homeroom.HomeroomProxyApplyForm.27')}
                    </span>
                  )}
                </Label>
                {absType === '병결' ? (
                  <AbsenceDiseaseSelector
                    value={absReason}
                    initialCategory={absDiseaseCategory}
                    initialDiseaseName={absDiseaseName}
                    onChange={(val, meta) => {
                      setAbsReason(val);
                      if (meta?.category && setAbsDiseaseCategory) setAbsDiseaseCategory(meta.category);
                      if (meta?.diseaseName && setAbsDiseaseName) setAbsDiseaseName(meta.diseaseName);
                    }}
                  />
                ) : (
                  <Textarea
                    placeholder={getAbsenceGuidance(absType).reasonPlaceholder}
                    value={absReason}
                    onChange={(e) => setAbsReason(e.target.value)}
                    rows={3}
                    className="text-xs bg-white resize-none flex-1 min-h-[60px]"
                  />
                )}
                <AbsenceEvidenceGuide absenceType={absType} compact />
              </div>

              {/* 결석 종류별 증빙서류 사진/PDF 첨부 (미인정 시 컨테이너 숨김) */}
              {getAbsenceGuidance(absType).requiresEvidence && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] sm:text-[11px] font-bold text-slate-600">
                    {getAbsenceGuidance(absType).evidenceTitle}
                  </Label>
                  <span className="text-[10px] text-slate-500 font-bold">
                    ({currentAttachments.length}/5)
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                {currentAttachments.length > 0 ? (
                  <div className="space-y-1.5">
                    {currentAttachments.map((att, idx) => {
                      const isPdf = att.data?.startsWith('data:application/pdf') || att.name?.toLowerCase().endsWith('.pdf');
                      return (
                        <div key={idx} className="flex items-center gap-2 bg-slate-50 p-2 rounded-lg border border-slate-200">
                          <div className="shrink-0">
                            {isPdf ? (
                              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex flex-col items-center justify-center text-rose-600 shadow-2xs">
                                <FileText className="w-4 h-4" />
                                <span className="text-[7px] font-black uppercase tracking-tighter">PDF</span>
                              </div>
                            ) : (
                              <img
                                src={att.data}
                                alt={t('c.parents_apply.MobileFormCard.3', { v: idx + 1 })}
                                className="w-10 h-10 object-cover rounded border border-slate-300"
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                              {isPdf ? (
                                <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              ) : (
                                <FileImage className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                              <span className="text-xs font-bold text-slate-800 truncate">
                                {att.name || t('c.parents_apply.DesktopAbsenceForm.24', { v: idx + 1 })}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] text-emerald-600 font-medium">
                                {isPdf ? t('c.teacher.homeroom.HomeroomProxyApplyForm.28') : t('c.teacher.homeroom.HomeroomProxyApplyForm.29')}
                              </span>
                              <button
                                type="button"
                                onClick={() => openFileInNewTab(att.data, att.name)}
                                className="text-[10px] text-blue-600 hover:underline font-semibold inline-flex items-center gap-0.5"
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                                {t('c.parents_apply.DesktopAbsenceForm.25')}
                              </button>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveAttachment(idx)}
                            className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600 shrink-0"
                            title={t('delete')}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                    {currentAttachments.length < 5 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full h-7 text-xs font-bold border-dashed border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 flex items-center justify-center gap-1"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {t('c.parents_apply.MobileFormCard.5', { v: 5 - currentAttachments.length })}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 bg-slate-50/70 p-2 rounded-lg border border-dashed border-slate-300">
                    <span className="text-[11px] text-slate-500 leading-snug">
                      {t('c.teacher.homeroom.HomeroomProxyApplyForm.30', { evidenceHint: getAbsenceGuidance(absType).evidenceHint })}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 text-xs gap-1 font-semibold shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5 text-indigo-600" />
                      {t('c.teacher.homeroom.HomeroomProxyApplyForm.31')}
                    </Button>
                  </div>
                )}
              </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 법적 기준: 신청인(학부모) 명의 및 서명 표기 / 미등록 시 직접 입력 */}
      <div className="bg-amber-50/90 border border-amber-200/90 rounded-xl p-2 sm:p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs text-amber-900 shadow-2xs">
        <div className="flex flex-col gap-1.5 min-w-0">
          {/* 문서 작성일: 전화 확인 후 늦게 작성하는 경우 실제 신청(확인)일로 지정 */}
          {setApplyDate && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <label htmlFor="proxy-apply-date" className="font-bold text-[11px] text-amber-950 whitespace-nowrap">
                {t('c.document_view.83')}{' '} <span className="text-red-500" aria-hidden="true">*</span><span className="sr-only">{t('c.document_view.84')}</span>:
              </label>
              <Input
                id="proxy-apply-date"
                type="date"
                value={applyDate || ''}
                max={todayStr}
                onChange={(e) => setApplyDate(e.target.value)}
                aria-required="true"
                className={`h-7 w-36 bg-white text-xs font-bold text-blue-900 px-2 ${applyDate ? 'border-blue-200' : 'border-destructive'}`}
              />
              <span className="text-[11px] text-amber-800 font-medium break-keep">
                {docCategory === 'absence' ? t('c.teacher.homeroom.HomeroomProxyApplyForm.32') : t('c.teacher.homeroom.HomeroomProxyApplyForm.33')}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-[11px] text-amber-950">{t('c.teacher.homeroom.HomeroomProxyApplyForm.34')}{' '} <span className="text-red-500">*</span>:</span>
            <Input
              value={parentName}
              onChange={(e) => setParentName?.(e.target.value)}
              placeholder={t('c.teacher.homeroom.HomeroomProxyApplyForm.35')}
              className="h-7 w-36 bg-white border-blue-200 text-xs font-bold text-blue-900 px-2"
            />
            <span className="text-[11px] text-amber-800 font-medium">
              {parentSignature ? t('c.teacher.homeroom.HomeroomProxyApplyForm.36') : t('c.teacher.homeroom.HomeroomProxyApplyForm.37')}
            </span>
          </div>
        </div>
        <span className="text-[10px] text-amber-700 font-normal">
          {t('c.teacher.homeroom.HomeroomProxyApplyForm.38')}
        </span>
      </div>

      {/* 제출 액션 버튼 */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-1.5 pt-1 shrink-0">
        <p className="text-[10px] text-muted-foreground hidden sm:block">
          {t('c.teacher.homeroom.HomeroomProxyApplyForm.39')}
        </p>
        <Button
          size="default"
          onClick={onSubmit}
          disabled={isSubmitting || !selectedStudentId}
          className="w-full sm:w-auto font-bold px-4 h-9 gap-1.5 bg-primary shadow-sm hover:shadow-md transition-all text-xs"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t('processing')}
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('c.teacher.homeroom.HomeroomProxyApplyForm.40')}
              <ArrowRight className="w-3.5 h-3.5" />
            </>
          )}
        </Button>
      </div>
    </>
  );
}
