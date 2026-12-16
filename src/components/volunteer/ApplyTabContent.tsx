'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { TabsContent } from '@/components/ui/tabs';
import { Loader2, Send, Users, Search, Calendar, Building, MapPin } from 'lucide-react';
import type { VolunteerStudentItem } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

interface GroupPlanForm {
  startDate: string;
  endDate: string;
  startDayOfWeek: string;
  endDayOfWeek: string;
  totalDays: number;
  totalHours: number;
  institution: string;
  location: string;
  content: string;
  students: VolunteerStudentItem[];
}

export function ApplyTabContent({
  groupPlanForm,
  setGroupPlanForm,
  minSelectableDate,
  handleStudentChange,
  handleDateChange,
  setIsStudentSearchOpen,
  isSubmitting,
  handleSubmitGroupPlan,
  volunteerManagerName,
}: {
  groupPlanForm: GroupPlanForm;
  setGroupPlanForm: React.Dispatch<React.SetStateAction<GroupPlanForm>>;
  minSelectableDate: string;
  handleStudentChange: (index: number, field: keyof VolunteerStudentItem, val: string) => void;
  handleDateChange: (start: string, end: string) => void;
  setIsStudentSearchOpen: (open: boolean) => void;
  isSubmitting: boolean;
  handleSubmitGroupPlan: (e: React.FormEvent) => void;
  volunteerManagerName: string;
}) {
  const { t } = useTranslation();
  return (
    <TabsContent value="apply">
      <Card className="border shadow-xs">
        <CardHeader className="p-4 sm:p-5 bg-muted/20 border-b">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                {t('c.volunteer.ApplyTabContent.1')}
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {t('c.volunteer.ApplyTabContent.2')}{' '} {volunteerManagerName || '양유정'}{t('c.volunteer.ApplyTabContent.3')}
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs text-blue-700 bg-blue-50 border-blue-200">
              {t('c.volunteer.ApplyTabContent.4')}
            </Badge>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmitGroupPlan}>
          <CardContent className="p-4 sm:p-6 space-y-5">
            {/* 1. 학생 명단 20명 슬롯 테이블 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-bold flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-primary" />
                    {t('c.volunteer.ApplyTabContent.5')}
                  </Label>
                  <Badge variant="secondary" className="text-[11px]">
                    {t('c.volunteer.ApplyTabContent.6')}{' '} <b>{groupPlanForm.students.filter(s => s.name?.trim()).length}</b>{t('afterschool.teacher.person_count')}
                  </Badge>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs font-bold"
                  onClick={() => setIsStudentSearchOpen(true)}
                >
                  <Search className="w-3.5 h-3.5 mr-1" />
                  {t('c.volunteer.ApplyTabContent.7')}
                </Button>
              </div>

              {/* 2열 20명 슬롯 그리드 */}
              <div className="border rounded-xl overflow-hidden shadow-2xs">
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x">
                  {/* 좌측 1~10번 */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-center border-collapse">
                      <thead className="bg-muted/50 text-[11px] font-bold border-b">
                        <tr>
                          <th className="p-1.5 w-10">{t('c.volunteer.ApplyTabContent.8')}</th>
                          <th className="p-1.5 w-14">{t('student.grade')}</th>
                          <th className="p-1.5 w-12">{t('student.class')}</th>
                          <th className="p-1.5 w-14">{t('student.number')}</th>
                          <th className="p-1.5">{t('student.name')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-[11px]">
                        {groupPlanForm.students.slice(0, 10).map((s, idx) => (
                          <tr key={idx} className="hover:bg-muted/30">
                            <td className="p-1 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="p-1">
                              <Input
                                value={s.grade}
                                onChange={e => handleStudentChange(idx, 'grade', e.target.value)}
                                placeholder={t('student.grade')}
                                className="h-7 text-xs text-center p-1"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                value={s.classNum}
                                onChange={e => handleStudentChange(idx, 'classNum', e.target.value)}
                                placeholder={t('student.class')}
                                className="h-7 text-xs text-center p-1"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                value={s.studentNum}
                                onChange={e => handleStudentChange(idx, 'studentNum', e.target.value)}
                                placeholder={t('student.number')}
                                className="h-7 text-xs text-center p-1"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                value={s.name}
                                onChange={e => handleStudentChange(idx, 'name', e.target.value)}
                                placeholder={t('p.parents.setup.23')}
                                className="h-7 text-xs font-bold p-1"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* 우측 11~20번 */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-center border-collapse">
                      <thead className="bg-muted/50 text-[11px] font-bold border-b">
                        <tr>
                          <th className="p-1.5 w-10">{t('c.volunteer.ApplyTabContent.8')}</th>
                          <th className="p-1.5 w-14">{t('student.grade')}</th>
                          <th className="p-1.5 w-12">{t('student.class')}</th>
                          <th className="p-1.5 w-14">{t('student.number')}</th>
                          <th className="p-1.5">{t('student.name')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-[11px]">
                        {groupPlanForm.students.slice(10, 20).map((s, idx) => {
                          const realIdx = idx + 10;
                          return (
                            <tr key={realIdx} className="hover:bg-muted/30">
                              <td className="p-1 font-bold text-muted-foreground">{realIdx + 1}</td>
                              <td className="p-1">
                                <Input
                                  value={s.grade}
                                  onChange={e => handleStudentChange(realIdx, 'grade', e.target.value)}
                                  placeholder={t('student.grade')}
                                  className="h-7 text-xs text-center p-1"
                                />
                              </td>
                              <td className="p-1">
                                <Input
                                  value={s.classNum}
                                  onChange={e => handleStudentChange(realIdx, 'classNum', e.target.value)}
                                  placeholder={t('student.class')}
                                  className="h-7 text-xs text-center p-1"
                                />
                              </td>
                              <td className="p-1">
                                <Input
                                  value={s.studentNum}
                                  onChange={e => handleStudentChange(realIdx, 'studentNum', e.target.value)}
                                  placeholder={t('student.number')}
                                  className="h-7 text-xs text-center p-1"
                                />
                              </td>
                              <td className="p-1">
                                <Input
                                  value={s.name}
                                  onChange={e => handleStudentChange(realIdx, 'name', e.target.value)}
                                  placeholder={t('p.parents.setup.23')}
                                  className="h-7 text-xs font-bold p-1"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. 활동 기간 및 총 계획 시간 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-primary" />
                  {t('c.volunteer.ApplyTabContent.9')}
                </Label>
                <span className="text-[11px] text-red-600 font-bold">
                  {t('c.volunteer.ApplyTabContent.10', { minSelectableDate })}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('teacher_page.group_leader_management.start_date')}</Label>
                  <Input
                    type="date"
                    min={minSelectableDate}
                    value={groupPlanForm.startDate}
                    onChange={e => handleDateChange(e.target.value, groupPlanForm.endDate)}
                    required
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('teacher_page.group_leader_management.end_date')}</Label>
                  <Input
                    type="date"
                    min={groupPlanForm.startDate || minSelectableDate}
                    value={groupPlanForm.endDate}
                    onChange={e => handleDateChange(groupPlanForm.startDate, e.target.value)}
                    required
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">{t('c.volunteer.ApplyTabContent.11')}</Label>
                  <Input
                    type="number"
                    min={1}
                    value={groupPlanForm.totalHours}
                    onChange={e => setGroupPlanForm({ ...groupPlanForm, totalHours: Number(e.target.value) })}
                    required
                    className="h-8 text-xs mt-1 font-bold"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] text-amber-800 leading-relaxed">
                {t('p.parents.volunteer.30')}{' '} <b>{t('p.parents.volunteer.34', { v: groupPlanForm.startDate || 'YYYY-MM-DD', startDayOfWeek: groupPlanForm.startDayOfWeek, v2: groupPlanForm.endDate || 'YYYY-MM-DD', endDayOfWeek: groupPlanForm.endDayOfWeek })}</b> {' '}{t('p.parents.volunteer.31')}{' '} <b>{groupPlanForm.totalDays}</b>{t('p.parents.volunteer.32')}{' '} <b>{groupPlanForm.totalHours}</b>{t('p.parents.volunteer.33')}
                <br />
                <span className="text-red-600 font-semibold">{t('p.parents.volunteer.35')}</span>
              </div>
            </div>

            {/* 3. 대상 기관 및 장소 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-primary" />
                  {t('p.parents.volunteer.36')}
                </Label>
                <Input
                  value={groupPlanForm.institution}
                  onChange={e => setGroupPlanForm({ ...groupPlanForm, institution: e.target.value })}
                  placeholder={t('c.volunteer.ApplyTabContent.12')}
                  required
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  {t('p.parents.volunteer.38')}
                </Label>
                <Input
                  value={groupPlanForm.location}
                  onChange={e => setGroupPlanForm({ ...groupPlanForm, location: e.target.value })}
                  placeholder={t('c.volunteer.ApplyTabContent.13')}
                  required
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>

            {/* 4. 활동 내용 */}
            <div>
              <Label className="text-xs font-bold">{t('p.parents.volunteer.40')}</Label>
              <Textarea
                value={groupPlanForm.content}
                onChange={e => setGroupPlanForm({ ...groupPlanForm, content: e.target.value })}
                placeholder={t('c.volunteer.ApplyTabContent.14')}
                rows={4}
                required
                className="text-xs mt-1 leading-relaxed"
              />
            </div>

            {/* 안내 문구 */}
            <div className="text-[11px] text-red-600 bg-red-50/50 p-2.5 rounded-lg border border-red-100 leading-normal">
              {t('c.volunteer.ApplyTabContent.15')}{' '} <b>{t('c.volunteer.ApplyTabContent.17')}</b> {' '}{t('c.volunteer.ApplyTabContent.16')}
            </div>
          </CardContent>

          <CardFooter className="p-4 bg-muted/20 border-t flex justify-end gap-2">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-4 font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
              {t('c.volunteer.ApplyTabContent.18')}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </TabsContent>
  );
}
