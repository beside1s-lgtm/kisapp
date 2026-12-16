'use client';

import type { RefObject } from 'react';
import Link from 'next/link';
import { ArrowRightLeft, Download, GraduationCap, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/hooks/use-translation';

export interface GradeClassTreeItem {
  grade: string;
  classes: { classNum: string; count: number; key: string }[];
  totalCount: number;
}

/**
 * "진급 처리" 모달 (엑셀 서식 업로드 / 전교생 자동 진급).
 *
 * admin/students/page.tsx의 Dialog(isPromoteDialogOpen) 블록을 그대로
 * 옮긴 것으로, 상태와 처리 로직은 전부 부모(page.tsx)에 남아 있고
 * 이 컴포넌트는 순수하게 마크업만 담당한다 (동작 변경 없음).
 */
export interface PromoteStudentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gradeClassTree: GradeClassTreeItem[];
  promoteTemplateGrade: string;
  setPromoteTemplateGrade: (value: string) => void;
  promoteTemplateClass: string;
  setPromoteTemplateClass: (value: string) => void;
  promoteFileInputRef: RefObject<HTMLInputElement | null>;
  onDownloadTemplate: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAutoPromoteAll: () => void;
}

export function PromoteStudentsDialog({
  open,
  onOpenChange,
  gradeClassTree,
  promoteTemplateGrade,
  setPromoteTemplateGrade,
  promoteTemplateClass,
  setPromoteTemplateClass,
  promoteFileInputRef,
  onDownloadTemplate,
  onFileUpload,
  onAutoPromoteAll,
}: PromoteStudentsDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-8 text-xs px-2.5 font-bold whitespace-nowrap bg-purple-600 hover:bg-purple-700 text-white shadow-xs">
          <GraduationCap className="mr-1.5 h-3.5 w-3.5" /> {' '}{t('p.admin.students.PromoteStudentsDialog.1')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-purple-600" /> {' '}{t('p.admin.students.PromoteStudentsDialog.2')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('p.admin.students.PromoteStudentsDialog.3')}
          </DialogDescription>
        </DialogHeader>

        {/* 학년도 전환은 전용 화면에서 (담임·조직도·학사일정과 함께 바꾸고 되돌릴 수 있음) */}
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-slate-800 space-y-2 break-keep">
          <p>
            <b className="text-primary">{t('p.admin.students.PromoteStudentsDialog.5')}</b> {' '}{t('p.admin.students.PromoteStudentsDialog.4')}
          </p>
          <p className="text-slate-600">{t('p.admin.students.PromoteStudentsDialog.6')}</p>
          <Button asChild size="sm" className="h-10 gap-1.5 font-bold">
            <Link href="/admin/year-transition">
              <ArrowRightLeft className="w-4 h-4" /> {' '}{t('p.admin.students.PromoteStudentsDialog.7')}
            </Link>
          </Button>
        </div>

        <Tabs defaultValue="excel" className="w-full py-2">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="excel" className="text-xs font-bold">{t('p.admin.students.PromoteStudentsDialog.8')}</TabsTrigger>
            <TabsTrigger value="auto" className="text-xs font-bold">{t('p.admin.students.PromoteStudentsDialog.9')}</TabsTrigger>
          </TabsList>

          <TabsContent value="excel" className="space-y-3 pt-3">
            <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl text-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-purple-950 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-purple-700" />
                  <span>{t('p.admin.students.PromoteStudentsDialog.10')}</span>
                </span>
              </div>

              <p className="text-purple-800 text-[11px] leading-relaxed">
                {t('p.admin.students.PromoteStudentsDialog.11')}{' '} <strong>{t('p.admin.students.PromoteStudentsDialog.13')}</strong>{t('p.admin.students.PromoteStudentsDialog.12')}
              </p>

              {/* 학년 및 반 선택 필터 바 */}
              <div className="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-lg border border-purple-200">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-purple-900">{t('p.field_trip_registry.8')}</Label>
                  <Select value={promoteTemplateGrade} onValueChange={(val) => {
                    setPromoteTemplateGrade(val);
                    setPromoteTemplateClass('all');
                  }}>
                    <SelectTrigger className="h-8 text-xs bg-purple-50/50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('p.field_trip_registry.9')}</SelectItem>
                      <SelectItem value="1">{t('c.afterschool.teacher.AfterschoolBillingModal.40')}</SelectItem>
                      <SelectItem value="2">{t('c.afterschool.teacher.AfterschoolBillingModal.41')}</SelectItem>
                      <SelectItem value="3">{t('c.afterschool.teacher.AfterschoolBillingModal.42')}</SelectItem>
                      <SelectItem value="4">{t('c.afterschool.teacher.AfterschoolBillingModal.43')}</SelectItem>
                      <SelectItem value="5">{t('c.afterschool.teacher.AfterschoolBillingModal.44')}</SelectItem>
                      <SelectItem value="6">{t('c.afterschool.teacher.AfterschoolBillingModal.45')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold text-purple-900">{t('c.pe.TheoryExamManagement.100')}</Label>
                  <Select value={promoteTemplateClass} onValueChange={setPromoteTemplateClass}>
                    <SelectTrigger className="h-8 text-xs bg-purple-50/50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('c.health.HealthRecordManagement.93')}</SelectItem>
                      {promoteTemplateGrade !== 'all' ? (
                        (gradeClassTree.find(g => g.grade === promoteTemplateGrade)?.classes || []).map(c => (
                          <SelectItem key={c.classNum} value={c.classNum}>{t('p.admin.students.PromoteStudentsDialog.14', { classNum: c.classNum, count: c.count })}</SelectItem>
                        ))
                      ) : (
                        ['1', '2', '3', '4', '5', '6', '7', '8'].map(c => (
                          <SelectItem key={c} value={c}>{t('c.pe.AiIntelligenceCenterDialog.24', { c })}</SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={onDownloadTemplate}
                className="w-full h-8 text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white shadow-xs"
              >
                <Download className="w-3.5 h-3.5 mr-1 text-white shrink-0" />
                {promoteTemplateGrade === 'all' ? t('p.field_trip_registry.9') : t('p.admin.students.PromoteStudentsDialog.16', { promoteTemplateGrade })} {promoteTemplateClass === 'all' ? t('c.health.HealthRecordManagement.93') : t('p.admin.students.PromoteStudentsDialog.17', { promoteTemplateClass })} {' '}{t('p.admin.students.PromoteStudentsDialog.15')}
              </Button>
            </div>

            <div className="space-y-1 pt-1">
              <Label className="text-xs font-bold text-slate-700">{t('p.admin.students.PromoteStudentsDialog.18')}</Label>
              <Input type="file" ref={promoteFileInputRef} onChange={onFileUpload} accept=".xlsx, .xls" className="text-xs h-9 cursor-pointer" />
            </div>
          </TabsContent>

          <TabsContent value="auto" className="space-y-3 pt-3">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
              <p className="font-bold text-amber-900">{t('p.admin.students.PromoteStudentsDialog.19')}</p>
              <p className="text-amber-800">
                {t('p.admin.students.PromoteStudentsDialog.20')}
              </p>
            </div>
            <Button onClick={onAutoPromoteAll} className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold">
              <Sparkles className="mr-1.5 h-4 w-4" /> {' '}{t('p.admin.students.PromoteStudentsDialog.21')}
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
