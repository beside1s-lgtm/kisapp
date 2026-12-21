'use client';

import type { RefObject } from 'react';
import { Camera, Edit3, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Combobox } from '@/components/ui/combobox';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { useTranslation } from '@/hooks/use-translation';

/**
 * "학생 마스터 정보 수정" 모달.
 *
 * admin/students/page.tsx의 Dialog(isEditDialogOpen) 블록을 그대로
 * 옮긴 것으로, editStudentForm 상태와 저장/삭제/사진 처리 로직은 전부
 * 부모(page.tsx)에 남아 있고 이 컴포넌트는 순수하게 마크업만 담당한다
 * (동작 변경 없음).
 */
export interface EditStudentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editStudentForm: Partial<MasterStudent>;
  setEditStudentForm: (updater: (prev: Partial<MasterStudent>) => Partial<MasterStudent>) => void;
  editPhotoInputRef: RefObject<HTMLInputElement | null>;
  onPhotoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  destinationOptions: { value: string; label: string }[];
  students: MasterStudent[];
  onSave: () => void;
  onDeleteStudent: (student: MasterStudent | string) => void;
  onPurgeStudent: (student: MasterStudent | string, name?: string) => void;
}

export function EditStudentDialog({
  open,
  onOpenChange,
  editStudentForm,
  setEditStudentForm,
  editPhotoInputRef,
  onPhotoChange,
  destinationOptions,
  students,
  onSave,
  onDeleteStudent,
  onPurgeStudent,
}: EditStudentDialogProps) {
  const { t } = useTranslation();
  const findEditTarget = (): MasterStudent | string | undefined => {
    const studentObj = students.find(
      s => s.studentId === editStudentForm.studentId || s.studentEmail === editStudentForm.studentEmail
    );
    return studentObj || editStudentForm.studentId;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] w-[96vw] max-h-[88vh] overflow-y-auto overflow-x-hidden p-6 sm:p-7 rounded-2xl">
        <DialogHeader className="pb-1">
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Edit3 className="h-4 w-4 text-indigo-600 shrink-0" /> {' '}{t('p.admin.students.EditStudentDialog.1')}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('p.admin.students.EditStudentDialog.2', { studentEmail: editStudentForm.studentEmail })}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1 text-xs">
          {/* 학생 사진 등록 및 2cm 최적화 섹션 */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-slate-800 text-xs">{t('c.teacher.homeroom.EditHomeroomStudentDialog.3')}</span>
              <Badge variant="outline" className="text-[10px] bg-indigo-50 border-indigo-200 text-indigo-700 font-medium px-2 py-0.5">
                {t('p.admin.students.EditStudentDialog.3')}
              </Badge>
            </div>
            <div className="flex items-center gap-4">
              <Avatar className="rounded-2xl border-2 border-indigo-200 shadow-2xs shrink-0 bg-white" style={{ width: '2cm', height: '2cm' }}>
                {editStudentForm.photoUrl ? (
                  <AvatarImage src={editStudentForm.photoUrl} alt={editStudentForm.name || t('c.teacher.homeroom.tools.EditTeamModal.8')} className="object-cover rounded-2xl" />
                ) : (
                  <AvatarFallback className="bg-indigo-50 text-indigo-700 font-bold text-xs rounded-2xl">
                    {t('c.teacher.homeroom.EditHomeroomStudentDialog.5')}
                  </AvatarFallback>
                )}
              </Avatar>
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="file"
                    ref={editPhotoInputRef}
                    onChange={onPhotoChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="h-8 text-xs px-3 bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold cursor-pointer shadow-2xs"
                  >
                    <Camera className="w-3.5 h-3.5 mr-1" />
                    {t('p.admin.students.EditStudentDialog.4')}
                  </Button>
                  {editStudentForm.photoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditStudentForm(prev => ({ ...prev, photoUrl: '' }))}
                      className="h-8 text-xs px-2 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      {t('c.teacher.disease.StaffDiseaseForm.54')}
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed break-words whitespace-normal">
                  {t('p.admin.students.EditStudentDialog.5')}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">{t('p.admin.students.EditStudentDialog.6')}</Label>
            <Input value={editStudentForm.studentEmail || ''} disabled className="h-8 bg-slate-100 font-mono text-xs text-slate-600" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('p.parents.setup.23')}</Label>
              <Input
                value={editStudentForm.name || ''}
                onChange={e => setEditStudentForm(prev => ({ ...prev, name: e.target.value }))}
                className="h-8 text-xs font-medium"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">{t('c.parent_settings_dialog.15')}</Label>
              <Input
                value={editStudentForm.nameEn || ''}
                onChange={e => setEditStudentForm(prev => ({ ...prev, nameEn: e.target.value }))}
                placeholder={t('p.admin.students.EditStudentDialog.7')}
                className="h-8 text-xs font-medium"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-slate-600">{t('student.grade')}</Label>
              <Input value={editStudentForm.grade || ''} onChange={e => setEditStudentForm(prev => ({ ...prev, grade: e.target.value }))} className="h-8 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-600">{t('student.class')}</Label>
              <Input value={editStudentForm.classNum || ''} onChange={e => setEditStudentForm(prev => ({ ...prev, classNum: e.target.value }))} className="h-8 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-600">{t('student.number')}</Label>
              <Input value={editStudentForm.studentNum || ''} onChange={e => setEditStudentForm(prev => ({ ...prev, studentNum: e.target.value }))} className="h-8 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-600">{t('student.gender')} <span className="text-destructive" aria-hidden="true">*</span></Label>
              <Select
                value={editStudentForm.gender === 'Female' || editStudentForm.gender === 'Male' ? editStudentForm.gender : ''}
                onValueChange={(val: 'Male' | 'Female') => setEditStudentForm(prev => ({ ...prev, gender: val }))}
              >
                <SelectTrigger className={`h-8 text-xs ${editStudentForm.gender ? '' : 'border-destructive'}`} aria-required="true">
                  <SelectValue placeholder={t('student.select_gender')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">{t('c.teacher.homeroom.seating.StudentDetailModal.47')}</SelectItem>
                  <SelectItem value="Female">{t('c.teacher.homeroom.seating.StudentDetailModal.46')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-slate-600">{t('c.teacher.homeroom.HomeroomAttendanceTab.10')}</Label>
            <Input value={editStudentForm.contact || ''} onChange={e => setEditStudentForm(prev => ({ ...prev, contact: e.target.value }))} className="h-8 text-xs" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-slate-700 font-bold">{t('p.parents.setup.24')}</Label>
              <span className="text-[10px] text-indigo-600 font-medium">{t('p.admin.students.EditStudentDialog.8')}</span>
            </div>
            <Combobox
              options={destinationOptions}
              value={editStudentForm.address || null}
              onSelect={(val) => setEditStudentForm(prev => ({ ...prev, address: val || '' }))}
              placeholder={t('p.admin.students.EditStudentDialog.9')}
              modal={true}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-600 flex items-center justify-between">
              <span>{t('p.admin.students.StudentDetailDialog.51')}</span>
              <Badge variant="outline" className="text-[10px] bg-slate-100 text-slate-600 font-normal">{t('p.admin.students.EditStudentDialog.10')}</Badge>
            </Label>
            <Input value={editStudentForm.kisbusNo || editStudentForm.busSummary?.assignedBusName || t('p.admin.students.EditStudentDialog.11')} disabled className="h-8 bg-slate-100 font-mono text-xs text-slate-600 cursor-not-allowed" />
          </div>
        </div>
        <DialogFooter className="pt-2 flex items-center justify-between sm:justify-between w-full">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                const target = findEditTarget();
                if (target) onDeleteStudent(target);
              }}
              className="text-xs text-slate-600 hover:bg-slate-100 font-medium"
              title={t('p.admin.students.StudentDetailDialog.6')}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" /> {' '}{t('p.admin.students.StudentDetailDialog.5')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                const target = findEditTarget();
                if (target) onPurgeStudent(target, editStudentForm.name);
              }}
              className="text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 font-bold"
              title={t('p.admin.students.StudentDetailDialog.8')}
            >
              {t('p.admin.students.EditStudentDialog.12')}
            </Button>
          </div>
          <Button onClick={onSave} className="h-9 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs px-5">{t('c.handover.HandoverDirectEditDialog.27')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
