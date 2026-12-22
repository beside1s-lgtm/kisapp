'use client';

import { Bus, Calendar, Edit3, GraduationCap, Plus, Search, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { linkMasterStudentSiblings, unlinkMasterStudentSibling } from '@/lib/services/masterStudentService';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { TransferPendingBanner } from './TransferPendingBanner';
import { CouncilHistoryList } from '@/components/student-council/CouncilHistoryList';
import { useTranslation } from '@/hooks/use-translation';

/**
 * 학생 1인 4-in-1 통합 프로필 상세 모달 (학학년도 아카이브 누적 조회 지원).
 *
 * admin/students/page.tsx의 Dialog(isDetailDialogOpen) 블록을 그대로
 * 옮긴 것으로, selectedStudent 등 상태와 수정/삭제/전학 처리 로직은
 * 전부 부모(page.tsx)에 남아 있고 이 컴포넌트는 순수하게 마크업만
 * 담당한다 (동작 변경 없음).
 */
export interface StudentDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedStudent: MasterStudent;
  selectedAcademicYear: number;
  setSelectedAcademicYear: (year: number) => void;
  currentSiblings: MasterStudent[];
  siblingCandidates: MasterStudent[];
  siblingSearchQuery: string;
  setSiblingSearchQuery: (value: string) => void;
  onEditStudent: (student: MasterStudent) => void;
  onDeleteStudent: (student: MasterStudent) => void;
  onPurgeStudent: (student: MasterStudent) => void;
}

export function StudentDetailDialog({
  open,
  onOpenChange,
  selectedStudent,
  selectedAcademicYear,
  setSelectedAcademicYear,
  currentSiblings,
  siblingCandidates,
  siblingSearchQuery,
  setSiblingSearchQuery,
  onEditStudent,
  onDeleteStudent,
  onPurgeStudent,
}: StudentDetailDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const currentYearNum = new Date().getFullYear();
  const historyList = selectedStudent.academicHistory || [];
  const selectedHist = historyList.find(h => h.academicYear === selectedAcademicYear);

  const displayGradeStr = selectedHist ? selectedHist.grade : selectedStudent.grade;
  const displayClassStr = selectedHist ? selectedHist.classNum : selectedStudent.classNum;
  const displayNumStr = selectedHist ? selectedHist.studentNum : selectedStudent.studentNum;
  const isArchivedYear = selectedAcademicYear !== currentYearNum;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-2xl">
        <DialogHeader className="pb-2 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Avatar className="rounded-2xl border-2 border-indigo-200 shadow-sm shrink-0 bg-white" style={{ width: '2cm', height: '2cm' }}>
                {selectedStudent.photoUrl ? (
                  <AvatarImage src={selectedStudent.photoUrl} alt={selectedStudent.name} className="object-cover rounded-2xl" />
                ) : (
                  <AvatarFallback className="bg-indigo-100 text-indigo-700 font-extrabold text-sm rounded-2xl">
                    {selectedStudent.name.slice(0, 2)}
                  </AvatarFallback>
                )}
              </Avatar>
              <div>
                <DialogTitle className="text-xl font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                  <span>{t('p.admin.students.StudentDetailDialog.1', { name: selectedStudent.name })}</span>
                  <Badge className="bg-indigo-600 text-white text-xs font-bold">
                    {t('p.admin.students.StudentDetailDialog.2', { displayGradeStr, displayClassStr })}{' '} {displayNumStr ? t('p.admin.students.StudentDetailDialog.3', { displayNumStr }) : ''}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 font-mono mt-0.5">
                  {t('p.admin.students.StudentDetailDialog.4', { studentEmail: selectedStudent.studentEmail })}
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => onEditStudent(selectedStudent)} className="h-8 text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50">
                <Edit3 className="mr-1 h-3.5 w-3.5" /> {' '}{t('c.teacher.homeroom.HomeroomAttendanceTab.6')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => onDeleteStudent(selectedStudent)} className="h-8 text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-50" title={t('p.admin.students.StudentDetailDialog.6')}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> {' '}{t('p.admin.students.StudentDetailDialog.5')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => onPurgeStudent(selectedStudent)} className="h-8 text-xs font-bold border-rose-300 text-rose-600 hover:bg-rose-50 hover:border-rose-400" title={t('p.admin.students.StudentDetailDialog.8')}>
                {t('p.admin.students.StudentDetailDialog.7')}
              </Button>
            </div>
          </div>

          <TransferPendingBanner student={selectedStudent} />

          {/* 학학년도 선택 셀렉터 바 - 누적 이력 아카이브 뷰어 */}
          <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white p-3 rounded-xl mt-3 space-y-1.5 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-indigo-200 whitespace-nowrap">{t('p.admin.students.StudentDetailDialog.9')}</span>
                <Select value={String(selectedAcademicYear)} onValueChange={(val) => setSelectedAcademicYear(parseInt(val, 10))}>
                  <SelectTrigger className="h-8 text-xs bg-white text-slate-900 font-bold border-0 w-60 shadow-xs focus:ring-2 focus:ring-amber-400">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value={String(currentYearNum)} className="text-xs font-bold text-indigo-950">
                      {t('p.admin.students.StudentDetailDialog.10', { currentYearNum, grade: selectedStudent.grade })}
                    </SelectItem>
                    {historyList.map(h => (
                      <SelectItem key={h.academicYear} value={String(h.academicYear)} className="text-xs font-semibold text-slate-800">
                        {t('p.admin.students.StudentDetailDialog.11', { academicYear: h.academicYear, grade: h.grade, classNum: h.classNum })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isArchivedYear ? (
                <Badge className="bg-amber-400 text-amber-950 font-black text-xs px-2.5 py-0.5 shadow-xs">
                  {t('p.admin.students.StudentDetailDialog.12', { selectedAcademicYear })}
                </Badge>
              ) : (
                <Badge className="bg-indigo-700/80 text-indigo-100 font-bold text-[11px] px-2 py-0.5">
                  {t('p.admin.students.StudentDetailDialog.13', { currentYearNum })}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-indigo-200/90 font-medium">
              💡 <strong>{t('p.admin.students.StudentDetailDialog.16')}</strong>{t('p.admin.students.StudentDetailDialog.14')}{' '} <strong>{t('p.admin.students.StudentDetailDialog.17')}</strong>{t('p.admin.students.StudentDetailDialog.15')}
            </p>
          </div>
        </DialogHeader>

        {/* 5개 탭 메인 메뉴 */}
        <Tabs defaultValue="profile" className="w-full mt-3">
          <TabsList className="grid grid-cols-3 sm:grid-cols-6 h-auto gap-1 w-full bg-slate-100 p-1 rounded-xl">
            <TabsTrigger value="profile" className="text-xs font-bold whitespace-nowrap">{t('p.admin.students.StudentDetailDialog.18')}</TabsTrigger>
            <TabsTrigger value="afterschool" className="text-xs font-bold whitespace-nowrap">{t('p.admin.students.StudentDetailDialog.19')}</TabsTrigger>
            <TabsTrigger value="bus" className="text-xs font-bold whitespace-nowrap">{t('c.teacher.homeroom.HomeroomAttendanceTab.12')}</TabsTrigger>
            <TabsTrigger value="attendance" className="text-xs font-bold whitespace-nowrap">{t('p.admin.students.StudentDetailDialog.20')}</TabsTrigger>
            <TabsTrigger value="council" className="text-xs font-bold whitespace-nowrap">학생 자치 ({(selectedStudent.councilHistory || []).length})</TabsTrigger>
            <TabsTrigger value="history" className="text-xs font-bold whitespace-nowrap text-purple-700">{t('p.admin.students.StudentDetailDialog.21', { length: historyList.length })}</TabsTrigger>
          </TabsList>

          {/* Tab 1: 기본 인적사항 */}
          <TabsContent value="profile" className="space-y-3 pt-3">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block mb-1">{t('p.admin.students.StudentDetailDialog.22')}</span>
                <span className="font-mono font-bold text-slate-800 text-sm">{selectedStudent.studentEmail}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block mb-1">{t('c.teacher.homeroom.HomeroomAttendanceTab.10')}</span>
                <span className="font-bold text-slate-800 text-sm">{selectedStudent.contact || t('p.admin.students.StudentDetailDialog.23')}</span>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
                <span className="text-indigo-700 block mb-1 font-semibold">{t('p.admin.students.StudentDetailDialog.24')}</span>
                <span className="font-bold text-indigo-950 text-sm">
                  {t('p.admin.students.StudentDetailDialog.25', { selectedAcademicYear, displayGradeStr, displayClassStr })}{' '} {displayNumStr ? t('p.admin.students.StudentDetailDialog.3', { displayNumStr }) : ''})
                  {isArchivedYear && <span className="ml-1.5 text-xs text-amber-700 font-bold">{t('p.admin.students.StudentDetailDialog.26')}</span>}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block mb-1">{t('student.gender')}</span>
                {(() => {
                  const raw = selectedStudent.gender;
                  const lower = String(raw || '').trim().toLowerCase();
                  const isMale = lower === 'male' || lower === '남' || lower === '남학생' || lower === '남자' || lower === 'm';
                  const isFemale = lower === 'female' || lower === '여' || lower === '여학생' || lower === '여자' || lower === 'f' || lower === 'w';
                  if (isMale) {
                    return (
                      <span className="inline-flex items-center gap-1.5 font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-lg text-xs">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.47')}
                      </span>
                    );
                  }
                  if (isFemale) {
                    return (
                      <span className="inline-flex items-center gap-1.5 font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-lg text-xs">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.46')}
                      </span>
                    );
                  }
                  return <span className="font-bold text-slate-500 text-xs">{t('p.admin.students.StudentDetailDialog.23')}</span>;
                })()}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block mb-1">{t('p.parents.setup.24')}</span>
                <span className="font-medium text-slate-800">{selectedStudent.address || t('p.admin.students.StudentDetailDialog.27')}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-500 block">{t('p.admin.students.StudentDetailDialog.28')}</span>
                  <span className="text-[10px] text-slate-400">{t('p.admin.students.StudentDetailDialog.29')}</span>
                </div>
                <span className="font-medium text-slate-800 font-mono">
                  {selectedStudent.kisbusNo ? t('p.admin.students.StudentDetailDialog.30', { kisbusNo: selectedStudent.kisbusNo }) : t('p.admin.students.StudentDetailDialog.31')}
                </span>
              </div>
            </div>

            {/* 형제·자매 (가족) 연결 관리 */}
            <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-200 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="font-bold text-purple-950 flex items-center gap-1.5 text-sm">
                  <Users className="h-4 w-4 text-purple-700" /> {' '}{t('p.admin.students.StudentDetailDialog.32')}
                </h5>
                {currentSiblings.length > 0 && (
                  <Badge className="bg-purple-600 text-white font-bold text-[10px]">
                    {t('p.admin.students.StudentDetailDialog.33', { v: currentSiblings.length + 1 })}
                  </Badge>
                )}
              </div>

              {/* 연결된 형제자매 목록 */}
              {currentSiblings.length > 0 ? (
                <div className="space-y-1.5">
                  <span className="text-slate-500 text-[11px] font-semibold block">{t('p.admin.students.StudentDetailDialog.34')}</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentSiblings.map(sib => (
                      <div key={sib.studentId || sib.id} className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-purple-200/80 shadow-xs">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-7 w-7 rounded-full bg-purple-100 text-purple-800 text-xs font-bold shrink-0">
                            <AvatarFallback>{sib.name.slice(0, 2)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <span className="font-bold text-slate-900 block text-xs">{sib.name}</span>
                            <span className="text-[10px] text-muted-foreground">{t('p.admin.students.StudentDetailDialog.35', { grade: sib.grade, classNum: sib.classNum, contact: sib.contact })}</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10"
                          onClick={async () => {
                            if (!confirm(t('p.admin.students.StudentDetailDialog.37', { name: sib.name }))) return;
                            try {
                              await unlinkMasterStudentSibling(sib.studentId || sib.id!);
                              toast({ title: t('p.admin.students.StudentDetailDialog.38') });
                            } catch (e) {
                              toast({ title: t('c.teacher.homeroom.BusUnassignConfirmDialog.3'), variant: "destructive" });
                            }
                          }}
                        >
                          {t('p.admin.students.StudentDetailDialog.36')}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-slate-500 text-[11px]">
                  {t('p.admin.students.StudentDetailDialog.39')}
                </p>
              )}

              {/* 형제자매 검색 및 추가 폼 */}
              <div className="pt-2 border-t border-purple-200/60 space-y-1.5">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder={t('p.admin.students.StudentDetailDialog.40')}
                    value={siblingSearchQuery}
                    onChange={(e) => setSiblingSearchQuery(e.target.value)}
                    className="h-8 pl-8 text-xs bg-white"
                  />
                </div>

                {siblingCandidates.length > 0 && (
                  <div className="bg-white border border-purple-200 rounded-lg p-1 space-y-1 shadow-md">
                    {siblingCandidates.map(cand => (
                      <div
                        key={cand.studentId || cand.id}
                        className="flex items-center justify-between p-2 hover:bg-purple-50 rounded cursor-pointer transition-colors"
                        onClick={async () => {
                          try {
                            await linkMasterStudentSiblings([selectedStudent.studentId || selectedStudent.id!, cand.studentId || cand.id!]);
                            setSiblingSearchQuery('');
                            toast({ title: t('p.admin.students.StudentDetailDialog.41'), description: t('p.admin.students.StudentDetailDialog.42', { name: cand.name }) });
                          } catch (e: any) {
                            toast({ title: t('p.admin.students.StudentDetailDialog.43'), description: e.message, variant: "destructive" });
                          }
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs">{cand.name}</span>
                          <span className="text-[10px] text-muted-foreground">{t('p.admin.students.StudentDetailDialog.44', { grade: cand.grade, classNum: cand.classNum, studentEmail: cand.studentEmail })}</span>
                        </div>
                        <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 text-purple-700 border-purple-300">
                          <Plus className="w-3 h-3 mr-1" /> {' '}{t('p.admin.students.StudentDetailDialog.45')}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* Tab 2: 방과후 수강 & 청구 현황 */}
          <TabsContent value="afterschool" className="space-y-3 pt-4">
            <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs space-y-2">
              <h5 className="font-bold text-emerald-900 flex items-center gap-1.5 text-sm">
                <GraduationCap className="h-4 w-4" /> {' '}{t('p.admin.students.StudentDetailDialog.46')}
              </h5>
              <div className="flex justify-between items-center pt-1 border-t border-emerald-200/60">
                <span className="text-slate-600">{t('p.admin.students.StudentDetailDialog.47')}</span>
                <span className="font-bold text-emerald-800">{t('p.admin.students.StudentDetailDialog.48', { v: selectedStudent.afterschoolSummary?.enrolledCourseIds?.length || 0 })}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">{t('p.admin.students.StudentDetailDialog.49')}</span>
                <span className="font-black text-emerald-900 text-sm">
                  {t('c.afterschool.teacher.RefundManagement.20', { v: (selectedStudent.afterschoolSummary?.totalTuition || 0).toLocaleString() })}
                </span>
              </div>
            </div>
          </TabsContent>

          {/* Tab 3: 스쿨버스 노선 & 목적지 */}
          <TabsContent value="bus" className="space-y-3 pt-4">
            <div className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 text-xs space-y-2">
              <h5 className="font-bold text-sky-900 flex items-center gap-1.5 text-sm">
                <Bus className="h-4 w-4" /> {' '}{t('p.admin.students.StudentDetailDialog.50')}
              </h5>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-white/80 p-2.5 rounded-lg border border-sky-100">
                  <span className="text-slate-500 block">{t('p.admin.students.StudentDetailDialog.51')}</span>
                  <span className="font-bold text-sky-900">{selectedStudent.busSummary?.assignedBusName || t('c.teacher.homeroom.HomeroomAttendanceTab.17')}</span>
                </div>
                <div className="bg-white/80 p-2.5 rounded-lg border border-sky-100">
                  <span className="text-slate-500 block">{t('p.admin.students.StudentDetailDialog.52')}</span>
                  <span className="font-bold text-sky-900">{selectedStudent.busSummary?.assignedSeatNumber ? t('p.admin.students.StudentDetailDialog.53', { assignedSeatNumber: selectedStudent.busSummary.assignedSeatNumber }) : t('unassigned')}</span>
                </div>
                <div className="col-span-2 bg-white/80 p-2.5 rounded-lg border border-sky-100">
                  <span className="text-slate-500 block">{t('p.admin.students.StudentDetailDialog.54')}</span>
                  <span className="font-bold text-sky-900">{selectedStudent.address || selectedStudent.busSummary?.morningDestinationId || t('p.admin.students.StudentDetailDialog.23')}</span>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* Tab 4: 출결 & 체험학습 */}
          <TabsContent value="attendance" className="space-y-3 pt-4">
            <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs space-y-2">
              <h5 className="font-bold text-amber-900 flex items-center gap-1.5 text-sm">
                <Calendar className="h-4 w-4" /> {' '}{t('p.admin.students.StudentDetailDialog.55')}
              </h5>
              <p className="text-slate-600">
                {t('p.admin.students.StudentDetailDialog.56')}
              </p>
            </div>
          </TabsContent>

          {/* 학생 자치 임원 이력 */}
          <TabsContent value="council" className="space-y-3 pt-4">
            <CouncilHistoryList history={selectedStudent.councilHistory} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
