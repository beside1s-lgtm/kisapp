'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TabsContent } from '@/components/ui/tabs';
import { AlertTriangle, Loader2, Search, Download } from 'lucide-react';
import type { ApprovalDoc } from '@/lib/types';
import { unlinkedParts } from '@/lib/volunteer/records';
import { useTranslation } from '@/hooks/use-translation';

export function RegistryTabContent({
  allDocs,
  filteredDocs,
  loadingDocs,
  filterCategory,
  setFilterCategory,
  filterStatus,
  setFilterStatus,
  filterSearch,
  setFilterSearch,
  handleExportCsv,
  router,
  setPreviewDoc,
}: {
  allDocs: ApprovalDoc[];
  filteredDocs: ApprovalDoc[];
  loadingDocs: boolean;
  filterCategory: string;
  setFilterCategory: (val: string) => void;
  filterStatus: string;
  setFilterStatus: (val: string) => void;
  filterSearch: string;
  setFilterSearch: (val: string) => void;
  handleExportCsv: () => void;
  router: any;
  setPreviewDoc: (doc: ApprovalDoc | null) => void;
}) {
  const { t } = useTranslation();
  const unlinked = unlinkedParts(allDocs);
  return (
    <TabsContent value="registry" className="space-y-3">
      {/* 통계 요약 카드 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Card className="p-3 shadow-2xs">
          <div className="text-[11px] text-muted-foreground font-bold">{t('c.volunteer.RegistryTabContent.1')}</div>
          <div className="text-xl font-bold text-foreground mt-0.5">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: allDocs.length })}</div>
        </Card>
        <Card className="p-3 shadow-2xs">
          <div className="text-[11px] text-muted-foreground font-bold">{t('parents.history.badge_approved')}</div>
          <div className="text-xl font-bold text-green-700 mt-0.5">
            {allDocs.filter(d => d.status === 'approved').length}{t('p.registry.31')}
          </div>
        </Card>
        <Card className="p-3 shadow-2xs">
          <div className="text-[11px] text-muted-foreground font-bold">{t('p.parents.volunteer.77')}</div>
          <div className="text-xl font-bold text-teal-700 mt-0.5">
            {allDocs.filter(d => d.volunteerFormData?.reportSubmitted || d.reportSubmitted).length}{t('p.registry.31')}
          </div>
        </Card>
        <Card className="p-3 shadow-2xs">
          <div className="text-[11px] text-muted-foreground font-bold">{t('teacher_afterschool.docs_status_pending')}</div>
          <div className="text-xl font-bold text-amber-700 mt-0.5">
            {allDocs.filter(d => d.status === 'pending').length}{t('p.registry.31')}
          </div>
        </Card>
      </div>

      {/* 필터 및 검색 바 */}
      <Card className="p-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row gap-2 items-center justify-between">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="h-8 text-xs w-24">
                <SelectValue placeholder={t('p.teacher.registry.1')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="전체">{t('c.volunteer.RegistryTabContent.2')}</SelectItem>
                <SelectItem value="개인">{t('p.parents.volunteer.73')}</SelectItem>
                <SelectItem value="단체">{t('p.parents.volunteer.72')}</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="h-8 text-xs w-28">
                <SelectValue placeholder="결재상태" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="전체">{t('c.volunteer.RegistryTabContent.3')}</SelectItem>
                <SelectItem value="submitted">{t('c.volunteer.RegistryTabContent.4')}</SelectItem>
                <SelectItem value="pending">{t('p.parents.volunteer.75')}</SelectItem>
                <SelectItem value="approved">{t('parents.history.badge_approved')}</SelectItem>
                <SelectItem value="rejected">{t('ui.docstatus.rejected')}</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                value={filterSearch}
                onChange={e => setFilterSearch(e.target.value)}
                placeholder={t('c.volunteer.RegistryTabContent.5')}
                className="h-8 text-xs pl-8"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs font-bold"
              onClick={handleExportCsv}
            >
              <Download className="w-3.5 h-3.5 mr-1" />
              {t('c.volunteer.RegistryTabContent.6')}
            </Button>
          </div>
        </div>
      </Card>

      {unlinked.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-destructive break-keep" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          학생 계정과 연결되지 않아 개인별 누적에서 빠진 기록 {unlinked.length}건:{' '}
          {unlinked.slice(0, 5).map((u) => `${u.name}(${u.grade}-${u.classNum}, ${u.hours}시간)`).join(', ')}
          {unlinked.length > 5 && ' 외'}
        </p>
      )}

      {/* 관리대장 목록 테이블 */}
      <div className="border rounded-xl bg-card overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-muted/50 text-[11px] font-bold border-b text-slate-700">
              <tr>
                <th className="p-2.5 text-center w-12">{t('p.teacher.registry.1')}</th>
                <th className="p-2.5 w-32">학생명/인원</th>
                <th className="p-2.5 w-20 text-center">{t('student.grade_class')}</th>
                <th className="p-2.5">{t('c.volunteer.RegistryTabContent.7')}</th>
                <th className="p-2.5 w-36">{t('c.volunteer.RegistryTabContent.8')}</th>
                <th className="p-2.5 text-center w-16">{t('c.pe.PeSubmissionsViewDialog.11')}</th>
                <th className="p-2.5 text-center w-20">결재상태</th>
                <th className="p-2.5 text-center w-20">{t('c.volunteer.RegistryTabContent.9')}</th>
                <th className="p-2.5 text-center w-24">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y text-xs">
              {loadingDocs ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    {t('loading.data')}
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    {t('c.volunteer.RegistryTabContent.10')}
                  </td>
                </tr>
              ) : (
                filteredDocs.map(d => {
                  const v = (d.volunteerFormData || d.parentFormData || {}) as any;
                  const isGroup = v.category === 'group' || v.type === 'volunteer-group-plan';
                  const hasReport = Boolean(v.reportSubmitted || d.reportSubmitted);

                  return (
                    <tr key={d.id} className="hover:bg-muted/30">
                      <td className="p-2.5 text-center">
                        <Badge variant="outline" className={`text-[10px] ${isGroup ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'}`}>
                          {isGroup ? t('ui.group_activity') : t('c.afterschool.teacher.AdminControlRoom.155')}
                        </Badge>
                      </td>
                      <td className="p-2.5 font-bold">
                        {isGroup
                          ? t('ui.name_and_n_more', { name: v.groupStudents?.[0]?.name || '', n: (v.groupStudents?.length || 1) - 1 })
                          : (v.studentName || d.title)}
                      </td>
                      <td className="p-2.5 text-center text-muted-foreground">
                        {isGroup ? t('ui.group_activity') : (v.gradeClassNumber || `${v.grade || ''}-${v.classNum || ''}`)}
                      </td>
                      <td className="p-2.5">
                        <div className="font-semibold truncate max-w-[200px]">{v.institution || t('p.parents.volunteer.79')}</div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">{v.location || ''}</div>
                      </td>
                      <td className="p-2.5 text-[11px] text-muted-foreground whitespace-nowrap">
                        {v.period?.startDate} ~ {v.period?.endDate}
                      </td>
                      <td className="p-2.5 text-center font-bold">
                        {v.period?.totalHours || 0}h
                      </td>
                      <td className="p-2.5 text-center">
                        {d.status === 'submitted' && <Badge variant="outline" className="bg-sky-50 text-sky-700 text-[10px]">{t('c.afterschool.teacher.RefundManagement.16')}</Badge>}
                        {d.status === 'pending' && <Badge variant="outline" className="bg-amber-50 text-amber-700 text-[10px]">{t('c.afterschool.teacher.AdminControlRoom.138')}</Badge>}
                        {d.status === 'approved' && <Badge variant="outline" className="bg-green-50 text-green-700 text-[10px]">{t('c.afterschool.teacher.AdminControlRoom.139')}</Badge>}
                        {d.status === 'rejected' && <Badge variant="outline" className="bg-red-50 text-red-700 text-[10px]">{t('teacher_afterschool.docs_status_rejected')}</Badge>}
                      </td>
                      <td className="p-2.5 text-center">
                        {hasReport ? (
                          <Badge className="bg-teal-600 text-white text-[10px]">{t('teacher_page.bus_status_completed')}</Badge>
                        ) : (
                          <span className="text-muted-foreground text-[10px]">-</span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs font-bold"
                            onClick={() => router.push(`/documents/${d.id}`)}
                            title={t('p.parents.volunteer.81')}
                          >
                            {t('c.teacher.inspection.InspectionHistory.13')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground"
                            onClick={() => setPreviewDoc(d)}
                            title={t('p.parents.volunteer.82')}
                          >
                            {t('teacher_afterschool.print_sheet_short')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </TabsContent>
  );
}
