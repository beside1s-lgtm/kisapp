'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Settings, Plus, Trash2, Users, Sparkles, MapPin } from 'lucide-react';
import { saveUserProfile } from '@/lib/services/userService';
import type { UserProfile } from '@/lib/types';
import { getStudents, getDestinations } from '@/lib/kisbus';
import { Destination } from '@/lib/kisbus/types';
import { Combobox } from '@/components/ui/combobox';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { findMasterStudentId } from '@/lib/students/masterStudentResolver';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useTranslation } from '@/hooks/use-translation';

interface LinkedStudent {
  id: string;
  nameKo: string;
  nameEn: string;
  grade: string;
  studentClass: string;
  studentNumber?: string;
  gender?: 'Male' | 'Female';
  masterStudentId?: string;
}

export function ParentSettingsDialog() {
  const { t } = useTranslation();
  const { user, profile, fetchProfile, updateProfile } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [studentName, setStudentName] = useState('');
  const [studentNameEn, setStudentNameEn] = useState('');
  const [studentGrade, setStudentGrade] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentRelation, setParentRelation] = useState('부');
  const [phone, setPhone] = useState('');
  const [linkedStudents, setLinkedStudents] = useState<LinkedStudent[]>([]);

  // 거주지 정류장 상태
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [residenceDestinationId, setResidenceDestinationId] = useState<string | null>(null);
  const [useCustomResidence, setUseCustomResidence] = useState(false);
  const [customResidenceDestination, setCustomResidenceDestination] = useState('');

  useEffect(() => {
    if (open) {
      getDestinations().then(data => {
        data.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        setDestinations(data);
      }).catch(err => console.error("Error loading destinations:", err));

      if (profile) {
        setStudentName(profile.studentName || '');
        setStudentNameEn(profile.studentNameEn || '');
        setStudentGrade(profile.studentGrade || '');
        setStudentClass(profile.studentClass || '');
        setStudentNumber(profile.studentNumber || '');
        setParentName(profile.parentName || '');
        setParentRelation((profile as any)?.parentRelation || '부');
        setPhone(profile.parentPhone || '');
        setLinkedStudents(profile.linkedStudents || []);
        setResidenceDestinationId(profile.residenceDestinationId || null);
        setCustomResidenceDestination(profile.customResidenceDestination || '');
        if (profile.customResidenceDestination) setUseCustomResidence(true);
      }
    }
  }, [open, profile]);

  const destinationOptions = destinations.map(d => ({ value: d.id, label: d.name }));

  const handleAddLinkedStudent = () => {
    setLinkedStudents([
      ...linkedStudents,
      {
        id: `sib_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        nameKo: '',
        nameEn: '',
        grade: '1',
        studentClass: '1',
        studentNumber: '',
        gender: 'Male'
      }
    ]);
  };

  const handleAutoDetectSiblings = async () => {
    try {
      const students = await getStudents();
      const cleanPhone = phone.replace(/\D/g, '');
      if (!cleanPhone || cleanPhone.length < 5) {
        toast({ variant: 'destructive', title: t('p.parents.bus.apply.2'), description: t('c.parent_settings_dialog.2') });
        return;
      }

      const matches = students.filter(s => {
        const sPhone = (s.contact || '').replace(/\D/g, '');
        return sPhone.length > 5 && sPhone === cleanPhone && s.nameKo !== studentName;
      });

      if (matches.length === 0) {
        toast({ title: t('c.parent_settings_dialog.3'), description: t('c.parent_settings_dialog.4') });
        return;
      }

      let addedCount = 0;
      const nextList = [...linkedStudents];
      matches.forEach(m => {
        const exists = nextList.some(item => item.nameKo === m.nameKo || item.nameKo === m.name);
        if (!exists) {
          nextList.push({
            id: m.id || `sib_${Date.now()}`,
            nameKo: m.nameKo || m.name,
            nameEn: m.nameEn || m.name,
            grade: m.grade || '1',
            studentClass: m.class || '1',
            gender: (m.gender as 'Male' | 'Female') || 'Male'
          });
          addedCount++;
        }
      });

      setLinkedStudents(nextList);
      toast({ title: t('c.parent_settings_dialog.5'), description: t('c.parent_settings_dialog.6', { addedCount }) });
    } catch (err) {
      console.error('Auto detect error:', err);
    }
  };

  const handleRemoveLinkedStudent = (id: string) => {
    setLinkedStudents(linkedStudents.filter(s => s.id !== id));
  };

  const updateLinkedStudent = (index: number, field: keyof LinkedStudent, value: any) => {
    const updated = [...linkedStudents];
    updated[index] = { ...updated[index], [field]: value };
    setLinkedStudents(updated);
  };

  const handleSave = async () => {
    const targetEmail = user?.email || profile?.email || 'parent_test@kshcm.net';
    const targetUid = user?.uid || profile?.uid || 'test_parent_uid';

    if (!parentName.trim()) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.2') });
      return;
    }
    
    setIsSaving(true);
    try {
      // 공통 학생 키: 입력한 자녀 정보(이름·학년·반·번호)가 통합학생계정의 한 명과 일치할 때만 연결
      // (자녀 정보를 고쳤을 수 있으므로 기존 키를 재사용하지 않고 매번 다시 확인)
      const [primaryMasterId, ...siblingMasterIds] = await Promise.all([
        findMasterStudentId({ name: studentName, grade: studentGrade, classNum: studentClass, studentNum: studentNumber }),
        ...linkedStudents.map(s => findMasterStudentId({ name: s.nameKo, grade: s.grade, classNum: s.studentClass, studentNum: s.studentNumber })),
      ]);

      const payloadData: Partial<UserProfile> = {
        studentName: studentName.trim(),
        studentNameEn: studentNameEn.trim(),
        studentGrade,
        studentClass,
        studentNumber,
        masterStudentId: primaryMasterId || '',
        parentName: parentName.trim(),
        parentRelation: parentRelation.trim(),
        parentPhone: phone,
        residenceDestinationId: useCustomResidence ? null as any : residenceDestinationId || undefined,
        customResidenceDestination: useCustomResidence ? customResidenceDestination.trim() : undefined,
        linkedStudents: linkedStudents.map((s, i) => ({
          ...s,
          nameKo: s.nameKo.trim(),
          nameEn: s.nameEn.trim(),
          masterStudentId: siblingMasterIds[i] || ''
        }))
      };

      const res = await saveUserProfile(targetUid, targetEmail, payloadData);

      if (res.success) {
        toast({ title: t('c.dashboard.major_tasks_modal.30'), description: t('c.parent_settings_dialog.7') });
        if (updateProfile) {
          updateProfile({ ...payloadData, ...(res.profile || {}) });
        }
        setOpen(false);
      } else {
        throw new Error(res.error);
      }
    } catch (error: any) {
      console.error('Settings save failed:', error);
      toast({ variant: 'destructive', title: t('c.document_form.10'), description: error.message || t('c.parent_settings_dialog.8') });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
          <Settings className="h-5 w-5" />
          <span className="sr-only">{t('ui.sidebar.settings')}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[680px] md:max-w-[750px] w-[95vw] max-w-[95vw] max-h-[90vh] overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 rounded-2xl">
        <DialogHeader className="pb-2 border-b border-slate-100">
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Users className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>{t('c.parent_settings_dialog.9')}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 mt-1">
            {t('c.parent_settings_dialog.10')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 w-full max-w-full gap-3 sm:gap-4 py-2 sm:py-3 text-xs overflow-x-hidden min-w-0">
          {/* 학생 기본 인적사항 (한글 + 영문) */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3 w-full max-w-full min-w-0">
            <h4 className="font-bold text-slate-800 text-xs flex items-center justify-between">
              <span>{t('c.parent_settings_dialog.11')}</span>
              <span className="text-[11px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">{t('c.parent_settings_dialog.12')}</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              <div className="space-y-1">
                <Label htmlFor="sName" className="text-[11px] font-bold text-slate-600">{t('c.parent_settings_dialog.13')}</Label>
                <Input id="sName" value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="예: 강동윤" className="text-xs h-9 bg-white font-bold" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sNameEn" className="text-[11px] font-bold text-slate-600">{t('c.parent_settings_dialog.15')}</Label>
                <Input id="sNameEn" value={studentNameEn} onChange={(e) => setStudentNameEn(e.target.value)} placeholder="예: Kang Dongyoon" className="text-xs h-9 bg-white" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 min-w-0">
              <div className="space-y-1 min-w-0">
                <Label htmlFor="sGrade" className="text-[11px] font-bold text-slate-600">{t('student.grade')}</Label>
                <Input id="sGrade" inputMode="numeric" value={studentGrade} onChange={(e) => setStudentGrade(e.target.value.replace(/[^0-9]/g, ''))} placeholder="4" className="text-xs h-9 bg-white text-center font-bold px-1 w-full [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
              </div>
              <div className="space-y-1 min-w-0">
                <Label htmlFor="sClass" className="text-[11px] font-bold text-slate-600">{t('student.class')}</Label>
                <Input id="sClass" inputMode="numeric" value={studentClass} onChange={(e) => setStudentClass(e.target.value.replace(/[^0-9]/g, ''))} placeholder="4" className="text-xs h-9 bg-white text-center font-bold px-1 w-full [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
              </div>
              <div className="space-y-1 min-w-0">
                <Label htmlFor="sNum" className="text-[11px] font-bold text-slate-600">{t('student.number')}</Label>
                <Input id="sNum" inputMode="numeric" value={studentNumber} onChange={(e) => setStudentNumber(e.target.value.replace(/[^0-9]/g, ''))} placeholder="2" className="text-xs h-9 bg-white text-center px-1 w-full [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
              </div>
            </div>
          </div>

          {/* 학부모 기본 정보 (성명 + 관계 + 연락처) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 p-3 bg-slate-50/50 rounded-xl border border-slate-200 w-full max-w-full min-w-0">
            <div className="space-y-1">
              <Label htmlFor="pName" className="text-[11px] font-bold text-slate-600">{t('p.parents.setup.15')}{' '} <span className="text-destructive">*</span></Label>
              <Input id="pName" value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="예: 서고운" className="text-xs h-9 bg-white" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pRelation" className="text-[11px] font-bold text-slate-600">{t('c.parent_settings_dialog.18')}{' '} <span className="text-destructive">*</span></Label>
              <Select value={parentRelation} onValueChange={setParentRelation}>
                <SelectTrigger id="pRelation" className="text-xs h-9 bg-white">
                  <SelectValue placeholder={t('p.parents.setup.17')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="부">{t('p.parents.setup.18')}</SelectItem>
                  <SelectItem value="모">{t('p.parents.setup.19')}</SelectItem>
                  <SelectItem value="조부">{t('p.parents.setup.20')}</SelectItem>
                  <SelectItem value="조모">{t('p.parents.setup.21')}</SelectItem>
                  <SelectItem value="기타">{t('c.parent_settings_dialog.19')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pPhone" className="text-[11px] font-bold text-slate-600">{t('teacher_afterschool.th_parent_contact')}</Label>
              <Input id="pPhone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9-]/g, ''))} placeholder="0773365357" className="text-xs h-9 bg-white font-mono" />
            </div>
          </div>

          {/* 기본 거주지 / 스쿨버스 정류장 선택 */}
          <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2 w-full max-w-full min-w-0">
            <Label className="font-bold text-amber-900 text-xs flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{t('c.parent_settings_dialog.20')}</span>
            </Label>
            <p className="text-[11px] text-amber-800">
              {t('c.parent_settings_dialog.21')}
            </p>
            <Combobox 
              options={destinationOptions}
              value={residenceDestinationId}
              onSelect={setResidenceDestinationId}
              placeholder={t('c.parent_settings_dialog.22')}
              disabled={useCustomResidence}
            />
            <div className="flex items-center space-x-2 pt-1">
              <Checkbox 
                id="useCustomResidence" 
                checked={useCustomResidence} 
                onCheckedChange={(checked) => setUseCustomResidence(checked as boolean)} 
              />
              <label htmlFor="useCustomResidence" className="text-[11px] font-semibold text-slate-700 cursor-pointer">
                {t('c.parent_settings_dialog.23')}
              </label>
            </div>
            {useCustomResidence && (
              <Input 
                value={customResidenceDestination} 
                onChange={e => setCustomResidenceDestination(e.target.value)} 
                placeholder={t('p.parents.bus.apply.41')} 
                className="bg-white text-xs h-8 mt-1"
              />
            )}
          </div>

          {/* 형제/자매 (동일 가구 자녀) 연동 관리 */}
          <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-3 w-full max-w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <Label className="font-bold text-indigo-900 text-xs flex items-center gap-1.5 min-w-0">
                <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>{t('c.parent_settings_dialog.24', { length: linkedStudents.length })}</span>
              </Label>
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={handleAutoDetectSiblings}
                  className="h-7 text-[11px] font-bold bg-white text-indigo-700 hover:bg-indigo-100 border-indigo-200 px-1.5 sm:px-2.5 rounded-lg flex items-center justify-center min-w-0"
                >
                  <Sparkles className="w-3 h-3 mr-1 text-indigo-600 shrink-0" />
                  <span className="truncate">{t('c.parent_settings_dialog.25')}</span>
                </Button>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={handleAddLinkedStudent}
                  className="h-7 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-1.5 sm:px-2.5 rounded-lg flex items-center justify-center min-w-0"
                >
                  <Plus className="w-3 h-3 mr-1 shrink-0" />
                  <span className="truncate">{t('c.parent_settings_dialog.26')}</span>
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              {t('c.parent_settings_dialog.27')}
            </p>

            {linkedStudents.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                {linkedStudents.map((sib, index) => (
                  <div key={sib.id} className="relative p-3 bg-white border border-indigo-200 rounded-xl space-y-2 shadow-2xs">
                    <button 
                      type="button"
                      onClick={() => handleRemoveLinkedStudent(sib.id)}
                      className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-bold text-indigo-800 block">{t('c.parent_settings_dialog.28', { v: index + 1 })}</span>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold text-slate-500">{t('c.parent_settings_dialog.29')}</Label>
                        <Input value={sib.nameKo} onChange={e => updateLinkedStudent(index, 'nameKo', e.target.value)} placeholder="홍길순" className="text-xs h-8" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold text-slate-500">{t('c.parent_settings_dialog.31')}</Label>
                        <Input value={sib.nameEn} onChange={e => updateLinkedStudent(index, 'nameEn', e.target.value)} placeholder="Hong Gilsoon" className="text-xs h-8" />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold text-slate-500">{t('student.grade')}</Label>
                        <Input value={sib.grade} onChange={e => updateLinkedStudent(index, 'grade', e.target.value)} placeholder="2" className="text-xs h-8 text-center font-bold" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold text-slate-500">{t('student.class')}</Label>
                        <Input value={sib.studentClass} onChange={e => updateLinkedStudent(index, 'studentClass', e.target.value)} placeholder="1" className="text-xs h-8 text-center font-bold" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold text-slate-500">{t('student.gender')}</Label>
                        <Select value={sib.gender || 'Male'} onValueChange={(v) => updateLinkedStudent(index, 'gender', v)}>
                          <SelectTrigger className="text-xs h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Male">{t('p.parents.bus.apply.21')}</SelectItem>
                            <SelectItem value="Female">{t('p.parents.bus.apply.22')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic text-center p-3 bg-white rounded-lg border border-dashed border-indigo-200">
                {t('c.parent_settings_dialog.32')}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setOpen(false)} className="text-xs">{t('cancel')}</Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving} className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
            {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {t('c.parent_settings_dialog.33')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
