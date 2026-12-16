'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { TabsContent } from '@/components/ui/tabs';
import { Loader2, CheckCircle2, FileCheck } from 'lucide-react';
import type { ApprovalDoc } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

interface GroupReportForm {
  startTime: string;
  endTime: string;
  totalHours: number;
  activityPhotos: string[];
  institutionName: string;
  phone: string;
  personInCharge: string;
  signImageUrl: string;
}

export function ReportTabContent({
  originalPlanDoc,
  groupReportForm,
  setGroupReportForm,
  handlePhotoUpload,
  handleSubmitGroupReport,
  isSubmitting,
  setActiveTab,
}: {
  originalPlanDoc: ApprovalDoc | null;
  groupReportForm: GroupReportForm;
  setGroupReportForm: React.Dispatch<React.SetStateAction<GroupReportForm>>;
  handlePhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleSubmitGroupReport: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  setActiveTab: (tab: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <TabsContent value="report">
      {originalPlanDoc ? (
        <Card className="border shadow-xs">
          <CardHeader className="p-4 sm:p-5 bg-muted/20 border-b">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <FileCheck className="w-5 h-5 text-teal-600" />
                  {t('c.volunteer.ReportTabContent.1')}
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  {t('c.volunteer.ReportTabContent.2')}
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs text-teal-700 bg-teal-50 border-teal-200">
                {t('c.volunteer.ReportTabContent.3')}
              </Badge>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmitGroupReport}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              {/* 연동된 원본 계획서 요약 정보 */}
              <div className="bg-teal-50/60 border border-teal-200 p-3.5 rounded-xl space-y-1.5 text-xs">
                <div className="font-bold text-teal-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-600" />
                  {t('c.volunteer.ReportTabContent.4', { title: originalPlanDoc.title })}
                </div>
                <div className="text-slate-600 text-[11px]">
                  {t('c.volunteer.ReportTabContent.5')}{' '} <b>{t('c.teacher.homeroom.seating.TeamListModal.4', { v: originalPlanDoc.volunteerFormData?.groupStudents?.length || 1 })}</b> {' '}{t('p.parents.volunteer.48')}{' '} <b>{originalPlanDoc.volunteerFormData?.institution}</b> {' '}{t('p.parents.volunteer.49')}{' '} <b>{originalPlanDoc.volunteerFormData?.period?.startDate} ~ {originalPlanDoc.volunteerFormData?.period?.endDate}</b>
                </div>
              </div>

              {/* 실제 활동 시간대 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('c.volunteer.ReportTabContent.6')}</Label>
                  <Input
                    type="time"
                    value={groupReportForm.startTime}
                    onChange={e => setGroupReportForm({ ...groupReportForm, startTime: e.target.value })}
                    required
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('c.volunteer.ReportTabContent.7')}</Label>
                  <Input
                    type="time"
                    value={groupReportForm.endTime}
                    onChange={e => setGroupReportForm({ ...groupReportForm, endTime: e.target.value })}
                    required
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('c.volunteer.ReportTabContent.8')}</Label>
                  <Input
                    type="number"
                    min={1}
                    value={groupReportForm.totalHours}
                    onChange={e => setGroupReportForm({ ...groupReportForm, totalHours: Number(e.target.value) })}
                    required
                    className="h-8 text-xs mt-1 font-bold"
                  />
                </div>
              </div>

              <div className="text-[11px] text-red-600 font-medium">
                {t('p.parents.volunteer.55')}
              </div>

              {/* 활동 사진 업로드 (최대 2장) */}
              <div className="space-y-2">
                <Label className="text-xs font-bold">{t('p.parents.volunteer.56')}</Label>
                <Input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="text-xs h-9"
                />
                {groupReportForm.activityPhotos.length > 0 && (
                  <div className="flex gap-2.5 mt-2">
                    {groupReportForm.activityPhotos.map((src, i) => (
                      <div key={i} className="relative group border rounded-lg overflow-hidden">
                        <img src={src} alt={t('lost_and_found.photo')} className="h-20 w-32 object-cover" />
                        <button
                          type="button"
                          onClick={() => setGroupReportForm(prev => ({ ...prev, activityPhotos: prev.activityPhotos.filter((_, idx) => idx !== i) }))}
                          className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-5 h-5 text-[10px] flex items-center justify-center shadow-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 확인 기관 정보 */}
              <div className="bg-muted/40 p-3.5 rounded-xl border space-y-3">
                <div className="text-xs font-bold text-slate-700">{t('p.parents.volunteer.59')}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <Label className="text-[11px] text-muted-foreground">{t('p.parents.volunteer.60')}</Label>
                    <Input
                      value={groupReportForm.institutionName}
                      onChange={e => setGroupReportForm({ ...groupReportForm, institutionName: e.target.value })}
                      required
                      className="h-8 text-xs mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">{t('p.parents.volunteer.61')}</Label>
                    <Input
                      value={groupReportForm.phone}
                      onChange={e => setGroupReportForm({ ...groupReportForm, phone: e.target.value })}
                      placeholder={t('c.volunteer.ReportTabContent.9')}
                      className="h-8 text-xs mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">{t('p.parents.volunteer.63')}</Label>
                    <Input
                      value={groupReportForm.personInCharge}
                      onChange={e => setGroupReportForm({ ...groupReportForm, personInCharge: e.target.value })}
                      placeholder={t('c.volunteer.ReportTabContent.10')}
                      required
                      className="h-8 text-xs mt-1"
                    />
                  </div>
                </div>
              </div>
            </CardContent>

            <CardFooter className="p-4 bg-muted/20 border-t flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 text-xs"
                onClick={() => setActiveTab('history')}
              >
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}
                {t('c.volunteer.ReportTabContent.11')}
              </Button>
            </CardFooter>
          </form>
        </Card>
      ) : (
        <Card className="p-8 text-center border shadow-xs">
          <FileCheck className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="font-bold text-sm mb-1">{t('c.volunteer.ReportTabContent.12')}</p>
          <p className="text-xs text-muted-foreground mb-4">
            {t('c.volunteer.ReportTabContent.13')}
          </p>
          <Button size="sm" onClick={() => setActiveTab('history')}>
            {t('c.volunteer.ReportTabContent.14')}
          </Button>
        </Card>
      )}
    </TabsContent>
  );
}
