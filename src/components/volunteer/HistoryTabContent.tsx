'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TabsContent } from '@/components/ui/tabs';
import { Loader2, History, Building, Calendar, FileText, Printer, FileCheck } from 'lucide-react';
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

export function HistoryTabContent({
  loadingDocs,
  allDocs,
  user,
  router,
  setPreviewDoc,
  setOriginalPlanDoc,
  setGroupReportForm,
  setActiveTab,
}: {
  loadingDocs: boolean;
  allDocs: ApprovalDoc[];
  user: any;
  router: any;
  setPreviewDoc: (doc: ApprovalDoc | null) => void;
  setOriginalPlanDoc: (doc: ApprovalDoc | null) => void;
  setGroupReportForm: React.Dispatch<React.SetStateAction<GroupReportForm>>;
  setActiveTab: (tab: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <TabsContent value="history">
      {loadingDocs ? (
        <div className="flex justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : allDocs.filter(d => d.requesterEmail?.toLowerCase() === user?.email?.toLowerCase()).length === 0 ? (
        <Card className="p-8 text-center border shadow-xs">
          <History className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="font-bold text-sm mb-1">{t('c.volunteer.HistoryTabContent.1')}</p>
          <p className="text-xs text-muted-foreground mb-4">
            {t('c.volunteer.HistoryTabContent.2')}
          </p>
          <Button size="sm" onClick={() => setActiveTab('apply')}>
            {t('c.volunteer.HistoryTabContent.3')}
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {allDocs
            .filter(d => d.requesterEmail?.toLowerCase() === user?.email?.toLowerCase())
            .map(doc => {
              const v = (doc.volunteerFormData || doc.parentFormData || {}) as any;
              const isGroup = v.category === 'group' || v.type === 'volunteer-group-plan';
              const isApproved = doc.status === 'approved';
              const hasReport = Boolean(v.reportSubmitted || doc.reportSubmitted);
              const needsReport = isApproved && !hasReport;

              return (
                <div
                  key={doc.id}
                  className="bg-card border rounded-xl p-4 shadow-xs hover:border-primary/40 transition-all space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={isGroup ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}>
                        {isGroup ? t('p.parents.volunteer.72') : t('p.parents.volunteer.73')}
                      </Badge>
                      <span className="text-xs font-bold text-foreground">
                        {doc.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {doc.status === 'submitted' && (
                        <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-200 text-xs font-bold">
                          {t('p.parents.volunteer.74')}
                        </Badge>
                      )}
                      {doc.status === 'pending' && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-xs font-bold">
                          {t('p.parents.volunteer.75')}
                        </Badge>
                      )}
                      {doc.status === 'approved' && (
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 text-xs font-bold">
                          {t('parents.history.badge_approved')}
                        </Badge>
                      )}
                      {doc.status === 'rejected' && (
                        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 text-xs font-bold">
                          {t('ui.docstatus.rejected')}
                        </Badge>
                      )}

                      {needsReport && (
                        <Badge className="bg-amber-500 text-white text-[10px] font-bold">
                          {t('p.parents.volunteer.76')}
                        </Badge>
                      )}
                      {hasReport && (
                        <Badge className="bg-teal-600 text-white text-[10px] font-bold">
                          {t('p.parents.volunteer.77')}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* 요약 정보 */}
                  <div className="bg-muted/30 p-2.5 rounded-lg text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Building className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('p.parents.volunteer.78')}{' '} <b>{v.institution || t('p.parents.volunteer.79')}</b> ({v.location || ''})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {t('p.parents.volunteer.80', { startDate: v.period?.startDate, endDate: v.period?.endDate, v: v.period?.totalDays || 1, v2: v.period?.totalHours || 0 })}
                      </span>
                    </div>
                    {isGroup && (
                      <div className="text-[11px] text-slate-500">
                        {t('c.volunteer.HistoryTabContent.4')}{' '} {(v.groupStudents || []).map((s: any) => s.name).filter(Boolean).join(', ')} {' '}{t('c.volunteer.HistoryTabContent.5', { v: v.groupStudents?.length || 0 })}
                      </div>
                    )}
                  </div>

                  {/* 액션 버튼 */}
                  <div className="flex items-center gap-2 pt-1 border-t">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs font-bold"
                      onClick={() => router.push(`/documents/${doc.id}`)}
                    >
                      <FileText className="w-3.5 h-3.5 mr-1" />
                      {t('p.parents.volunteer.81')}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs font-bold"
                      onClick={() => setPreviewDoc(doc)}
                    >
                      <Printer className="w-3.5 h-3.5 mr-1" />
                      {t('p.parents.volunteer.82')}
                    </Button>

                    {needsReport && (
                      <Button
                        size="sm"
                        className="h-8 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white ml-auto"
                        onClick={() => {
                          setOriginalPlanDoc(doc);
                          const prevV = (doc.volunteerFormData || doc.parentFormData || {}) as any;
                          setGroupReportForm(prev => ({
                            ...prev,
                            institutionName: prevV.institution || '',
                            totalHours: prevV.period?.totalHours || 4,
                          }));
                          setActiveTab('report');
                        }}
                      >
                        <FileCheck className="w-3.5 h-3.5 mr-1" />
                        {t('p.parents.volunteer.83')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </TabsContent>
  );
}
