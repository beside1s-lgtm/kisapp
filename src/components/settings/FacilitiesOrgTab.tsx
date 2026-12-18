'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Building2,
  Plus,
  Trash2,
  Edit3,
  RotateCcw,
  Search,
  CheckCircle2,
  UserCheck,
  ArrowRight,
  Save,
  School,
  Sparkles,
  Layers,
  HelpCircle,
  Loader2,
} from 'lucide-react';
import type { SchoolFacility, SchoolFacilityCategory } from '@/lib/safety/types';
import {
  getSchoolFacilities,
  saveSchoolFacility,
  saveSchoolFacilitiesBatch,
  deleteSchoolFacility,
  resetDefaultSchoolFacilities,
  invalidateSchoolFacilitiesCache,
} from '@/lib/services/safetyService';
import { getUsersDirectory, isFacultyMember } from '@/lib/services/userService';
import type { UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { useTranslation } from '@/hooks/use-translation';

export function FacilitiesOrgTab() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const currentYear = CURRENT_SCHOOL_YEAR; // 2026
  const nextYear = currentYear + 1; // 2027

  const [facilities, setFacilities] = useState<SchoolFacility[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // 검색 및 필터
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');

  // 차년도 학급 및 시설 매핑 모드 토글 (요구사항 5번)
  const [showNextYear, setShowNextYear] = useState<boolean>(false);

  // 개별 신규 추가/수정 모달 다이얼로그 상태
  const [editingFacility, setEditingFacility] = useState<Partial<SchoolFacility> | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  // 1. 데이터 로드 (시설 목록 및 순수 교직원 명단)
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [facList, allUsers] = await Promise.all([
        getSchoolFacilities(true),
        getUsersDirectory(),
      ]);

      setFacilities(facList);

      // 학생 및 학부모 100% 완전 배제한 순수 교직원만 선별
      const staffOnly = (allUsers || []).filter((u) => {
        if (!u || !u.email) return false;
        const emailLower = u.email.toLowerCase().trim();
        const roleLower = (u.role || '').toLowerCase().trim();

        if (
          roleLower.includes('학생') ||
          roleLower.includes('student') ||
          roleLower.includes('학부모') ||
          roleLower.includes('parent') ||
          roleLower === 'none' ||
          emailLower.includes('student') ||
          emailLower.includes('parent') ||
          /^\d{2,8}[a-zA-Z0-9._-]*@/i.test(emailLower) ||
          Boolean(u.studentNumber) ||
          Boolean(u.hashedPin)
        ) {
          return false;
        }

        return isFacultyMember(u);
      });

      staffOnly.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
      setUsers(staffOnly);
    } catch (e) {
      console.error('[FacilitiesOrgTab] loadData error:', e);
      toast({
        title: t('c.health.DiseaseSurveillanceManagement.3'),
        description: t('c.settings.FacilitiesOrgTab.1'),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 2. 검색 및 학년 필터링된 시설 목록
  const filteredFacilities = useMemo(() => {
    return facilities.filter((fac) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        fac.name.toLowerCase().includes(q) ||
        fac.fullName.toLowerCase().includes(q) ||
        (fac.assignedTeacherName && fac.assignedTeacherName.toLowerCase().includes(q)) ||
        (fac.nextYearName && fac.nextYearName.toLowerCase().includes(q)) ||
        (fac.nextYearTeacherName && fac.nextYearTeacherName.toLowerCase().includes(q)) ||
        fac.location.toLowerCase().includes(q);

      if (!matchSearch) return false;
      if (gradeFilter === 'all') return true;
      if (gradeFilter === 'special') return fac.category === 'special';
      if (gradeFilter === 'common') return fac.category === 'common' || fac.category === 'admin';
      return String(fac.grade) === gradeFilter;
    });
  }, [facilities, searchTerm, gradeFilter]);

  // 3. 인라인 변경 핸들러 (당해년도 담당 교사 즉시 변경)
  const handleAssignTeacherInline = (facilityId: string, teacherEmail: string) => {
    const selectedUser = users.find((u) => u.email.toLowerCase() === teacherEmail.toLowerCase());
    setFacilities((prev) =>
      prev.map((f) => {
        if (f.id !== facilityId) return f;
        return {
          ...f,
          assignedTeacherEmail: selectedUser?.email || '',
          assignedTeacherName: selectedUser?.name || '',
          assignedTeacherRole: selectedUser?.role || '교사',
        };
      })
    );
  };

  // 4. 인라인 변경 핸들러 (차년도 시설명 즉시 변경)
  const handleNextYearNameChange = (facilityId: string, nextName: string) => {
    setFacilities((prev) =>
      prev.map((f) => {
        if (f.id !== facilityId) return f;
        return {
          ...f,
          nextYearName: nextName,
          nextYearFullName: nextName,
          targetYear: currentYear,
          nextYear: nextYear,
        };
      })
    );
  };

  // 5. 인라인 변경 핸들러 (차년도 담당 교사 즉시 변경)
  const handleNextYearTeacherChange = (facilityId: string, teacherEmail: string) => {
    const selectedUser = users.find((u) => u.email.toLowerCase() === teacherEmail.toLowerCase());
    setFacilities((prev) =>
      prev.map((f) => {
        if (f.id !== facilityId) return f;
        return {
          ...f,
          nextYearTeacherEmail: selectedUser?.email || '',
          nextYearTeacherName: selectedUser?.name || '',
          targetYear: currentYear,
          nextYear: nextYear,
        };
      })
    );
  };

  // 6. 전체 목록 일괄 저장 (당해년도 + 차년도 매핑 동시 저장)
  const handleSaveAllBatch = async () => {
    setIsSaving(true);
    try {
      const res = await saveSchoolFacilitiesBatch(facilities);
      invalidateSchoolFacilitiesCache();
      if (res.success) {
        toast({
          title: t('c.settings.FacilitiesOrgTab.2'),
          description: t('c.settings.FacilitiesOrgTab.3', { count: res.count, nextYear }),
        });
      } else {
        throw new Error(res.error || '저장 실패');
      }
    } catch (e: any) {
      toast({
        title: t('c.document_form.10'),
        description: e.message || t('c.batch_document_print_modal.13'),
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // 7. 개별 신규 추가 다이얼로그 오픈
  const handleOpenNew = () => {
    const nextOrder = (facilities.length + 1) * 10;
    setEditingFacility({
      name: '',
      fullName: '',
      category: 'classroom',
      grade: 1,
      classNum: 1,
      location: '본관 1층',
      assignedTeacherName: '',
      assignedTeacherEmail: '',
      targetYear: currentYear,
      nextYear: nextYear,
      nextYearName: '',
      nextYearTeacherName: '',
      nextYearTeacherEmail: '',
      order: nextOrder,
      isActive: true,
    });
    setIsFormOpen(true);
  };

  // 8. 개별 수정 다이얼로그 오픈
  const handleEditModal = (fac: SchoolFacility) => {
    setEditingFacility({ ...fac });
    setIsFormOpen(true);
  };

  // 9. 개별 삭제
  const handleDelete = async (id: string, name: string) => {
    if (!confirm(t('c.settings.FacilitiesOrgTab.5', { name }))) return;
    try {
      await deleteSchoolFacility(id);
      setFacilities((prev) => prev.filter((f) => f.id !== id));
      toast({
        title: t('p.recalled.2'),
        description: t('c.settings.FacilitiesOrgTab.6', { name }),
      });
    } catch (e: any) {
      toast({
        title: t('p.inbox.29'),
        description: e.message || t('admin.bus_config.suggestions.delete_all.error'),
        variant: 'destructive',
      });
    }
  };

  // 10. 기본 시설 목록 복원
  const handleResetDefaults = async () => {
    if (
      !confirm(
        t('c.settings.FacilitiesOrgTab.7')
      )
    ) {
      return;
    }
    setIsLoading(true);
    try {
      const resetList = await resetDefaultSchoolFacilities();
      setFacilities(resetList);
      toast({
        title: t('c.settings.FacilitiesOrgTab.8'),
        description: t('c.settings.FacilitiesOrgTab.9', { length: resetList.length }),
      });
    } catch (e) {
      toast({
        title: t('c.pe.MeasurementManagement.55'),
        description: t('c.settings.FacilitiesOrgTab.10'),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // 11. 개별 저장 처리
  const handleSaveIndividualModal = async () => {
    if (!editingFacility) return;
    if (!editingFacility.name?.trim()) {
      alert(t('c.settings.FacilitiesOrgTab.11'));
      return;
    }

    const id =
      editingFacility.id ||
      (editingFacility.category === 'classroom'
        ? `fac_${editingFacility.grade}_${editingFacility.classNum}`
        : `fac_special_${Date.now()}`);

    const fullName =
      editingFacility.fullName ||
      (editingFacility.category === 'classroom'
        ? `${editingFacility.grade}학년 ${editingFacility.classNum}반`
        : editingFacility.name || '');

    const dataToSave: SchoolFacility = {
      id,
      name: editingFacility.name || '',
      fullName,
      category: (editingFacility.category as SchoolFacilityCategory) || 'classroom',
      grade: editingFacility.grade ? Number(editingFacility.grade) : undefined,
      classNum: editingFacility.classNum ? Number(editingFacility.classNum) : undefined,
      location: editingFacility.location || '본관',
      assignedTeacherName: editingFacility.assignedTeacherName || '',
      assignedTeacherEmail: editingFacility.assignedTeacherEmail || '',
      assignedTeacherRole: editingFacility.assignedTeacherRole || '교사',
      order: editingFacility.order || 999,
      isActive: editingFacility.isActive ?? true,
      createdAt: editingFacility.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      targetYear: currentYear,
      nextYear: nextYear,
      nextYearName: editingFacility.nextYearName || '',
      nextYearFullName: editingFacility.nextYearName || '',
      nextYearTeacherName: editingFacility.nextYearTeacherName || '',
      nextYearTeacherEmail: editingFacility.nextYearTeacherEmail || '',
    };

    setIsSaving(true);
    try {
      const res = await saveSchoolFacility(dataToSave);
      if (res.success && res.facility) {
        setFacilities((prev) => {
          const idx = prev.findIndex((f) => f.id === id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = res.facility!;
            return next;
          }
          return [...prev, res.facility!].sort((a, b) => a.order - b.order);
        });
        setIsFormOpen(false);
        setEditingFacility(null);
        toast({
          title: t('c.teacher.homeroom.EditHomeroomStudentDialog.13'),
          description: t('c.settings.FacilitiesOrgTab.13', { fullName }),
        });
      }
    } catch (e: any) {
      toast({
        title: t('c.document_form.10'),
        description: e.message || t('c.batch_document_print_modal.13'),
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. 상단 컨트롤 바 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 bg-slate-50/80 rounded-xl border border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <School className="w-5 h-5 text-[#0E6EB8]" />
            <h3 className="font-bold text-slate-900 text-sm">
              {t('c.settings.FacilitiesOrgTab.14', { length: facilities.length })}
            </h3>
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-semibold">
              {t('c.settings.FacilitiesOrgTab.15', { currentYear })}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {t('c.settings.FacilitiesOrgTab.16')}
          </p>
        </div>

        {/* 차년도 매핑 스위치 및 일괄 저장 버튼 */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 차년도 학급 및 시설 체크 스위치 (요구사항 5번) */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-50/80 border border-indigo-200 shadow-2xs">
            <Switch
              id="switch-next-year-mapping"
              checked={showNextYear}
              onCheckedChange={setShowNextYear}
            />
            <Label
              htmlFor="switch-next-year-mapping"
              className="text-xs font-bold text-indigo-950 cursor-pointer flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t('c.settings.FacilitiesOrgTab.17', { nextYear })}</span>
            </Label>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleOpenNew}
            className="h-8 text-xs font-bold gap-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('c.settings.FacilitiesOrgTab.18')}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleResetDefaults}
            variant="ghost"
            className="h-8 text-xs text-slate-500 hover:text-slate-800 gap-1"
            title={t('c.settings.FacilitiesOrgTab.19')}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('c.settings.FacilitiesOrgTab.20')}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={handleSaveAllBatch}
            className="h-8 text-xs font-bold gap-1.5 bg-[#0E6EB8] hover:bg-[#1f5e94] text-white shadow-2xs"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{showNextYear ? t('c.settings.FacilitiesOrgTab.21', { nextYear }) : t('c.settings.FacilitiesOrgTab.22')}</span>
          </Button>
        </div>
      </div>

      {/* 2. 차년도 매핑 안내 배너 (활성화 시) */}
      {showNextYear && (
        <div className="p-3 rounded-xl bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 text-xs text-indigo-900 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <div className="font-bold">
              {t('c.settings.FacilitiesOrgTab.23', { currentYear, nextYear })}
            </div>
            <div className="text-slate-600 leading-relaxed">
              {t('c.settings.FacilitiesOrgTab.24')}{' '} <b>{t('c.settings.FacilitiesOrgTab.27', { nextYear })}</b>{t('c.settings.FacilitiesOrgTab.25')}{' '} <b>{t('c.settings.FacilitiesOrgTab.28')}</b>{t('c.settings.FacilitiesOrgTab.26')}
            </div>
          </div>
        </div>
      )}

      {/* 3. 검색 및 필터 툴바 */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'all', label: t('teacher_page.all_buses') },
            { id: '1', label: t('c.afterschool.teacher.AfterschoolBillingModal.40') },
            { id: '2', label: t('c.afterschool.teacher.AfterschoolBillingModal.41') },
            { id: '3', label: t('c.afterschool.teacher.AfterschoolBillingModal.42') },
            { id: '4', label: t('c.afterschool.teacher.AfterschoolBillingModal.43') },
            { id: '5', label: t('c.afterschool.teacher.AfterschoolBillingModal.44') },
            { id: '6', label: t('c.afterschool.teacher.AfterschoolBillingModal.45') },
            { id: 'special', label: t('c.safety.inspection.InspectionGridTable.1') },
            { id: 'common', label: t('c.handover.fixture.FixtureHandoverEditor.59') },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setGradeFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                gradeFilter === f.id
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('c.settings.FacilitiesOrgTab.29')}
            className="h-8 pl-8 text-xs bg-white border-slate-300"
          />
        </div>
      </div>

      {/* 4. 시설 및 학급 목록 테이블 */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-tight">
              <tr>
                <th className="py-2.5 px-3 w-12 text-center">{t('c.volunteer.ApplyTabContent.8')}</th>
                <th className="py-2.5 px-3 w-20 text-center">{t('p.teacher.registry.1')}</th>
                <th className="py-2.5 px-3 font-semibold text-slate-900">
                  {t('c.settings.FacilitiesOrgTab.30', { currentYear })}
                </th>
                <th className="py-2.5 px-3 w-48 text-slate-900 font-semibold">
                  {t('c.settings.FacilitiesOrgTab.31', { currentYear })}
                </th>
                {showNextYear && (
                  <>
                    <th className="py-2.5 px-1 w-8 text-center text-indigo-500 font-bold">
                      ➔
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-indigo-950 bg-indigo-50/50">
                      {t('c.settings.FacilitiesOrgTab.32', { nextYear })}
                    </th>
                    <th className="py-2.5 px-3 w-48 font-semibold text-indigo-950 bg-indigo-50/50">
                      {t('c.settings.FacilitiesOrgTab.33', { nextYear })}
                    </th>
                  </>
                )}
                <th className="py-2.5 px-3 w-28 text-slate-600">{t('c.settings.FacilitiesOrgTab.34')}</th>
                <th className="py-2.5 px-3 w-20 text-center">{t('c.document_form.155')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={showNextYear ? 8 : 6} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0E6EB8]" />
                    {t('c.settings.FacilitiesOrgTab.35')}
                  </td>
                </tr>
              ) : filteredFacilities.length === 0 ? (
                <tr>
                  <td colSpan={showNextYear ? 8 : 6} className="py-12 text-center text-slate-400">
                    {t('c.settings.FacilitiesOrgTab.36')}
                  </td>
                </tr>
              ) : (
                filteredFacilities.map((fac, idx) => {
                  const isClass = fac.category === 'classroom';
                  return (
                    <tr
                      key={fac.id}
                      className="hover:bg-slate-50/70 transition-colors group"
                    >
                      {/* 순번 */}
                      <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>

                      {/* 구분 배지 */}
                      <td className="py-2 px-3 text-center">
                        {isClass ? (
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] px-1.5 py-0 font-bold"
                          >
                            {t('c.pe.PeTaskRequestDialog.7', { grade: fac.grade })}
                          </Badge>
                        ) : fac.category === 'special' ? (
                          <Badge
                            variant="outline"
                            className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] px-1.5 py-0 font-bold"
                          >
                            {t('c.safety.inspection.InspectionGridTable.1')}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-slate-100 text-slate-700 border-slate-300 text-[10px] px-1.5 py-0 font-bold"
                          >
                            {t('c.handover.fixture.FixtureHandoverEditor.59')}
                          </Badge>
                        )}
                      </td>

                      {/* 2026년 시설(학급)명 */}
                      <td className="py-2 px-3 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>{fac.fullName || fac.name}</span>
                          {!fac.isActive && (
                            <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-slate-200">
                              {t('admin.notifications.status_inactive')}
                            </Badge>
                          )}
                        </div>
                      </td>

                      {/* 2026년 담당 교사 (인라인 Select) */}
                      <td className="py-2 px-3">
                        <Select
                          value={fac.assignedTeacherEmail || 'UNASSIGNED'}
                          onValueChange={(val) =>
                            handleAssignTeacherInline(fac.id, val === 'UNASSIGNED' ? '' : val)
                          }
                        >
                          <SelectTrigger className="h-7 text-xs bg-white border-slate-200">
                            <SelectValue placeholder={t('c.handover.next_year_roster.AssigneePicker.1')}>
                              {fac.assignedTeacherName ? (
                                <span className="font-semibold text-slate-800">
                                  {fac.assignedTeacherName}
                                </span>
                              ) : (
                                <span className="text-slate-400">{t('ui.not_selected')}</span>
                              )}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            <SelectItem value="UNASSIGNED" className="text-slate-400">
                              {t('c.settings.FacilitiesOrgTab.37')}
                            </SelectItem>
                            {users.map((u) => (
                              <SelectItem key={u.email} value={u.email}>
                                {u.name} ({u.role || t('ui.role.교사')}{u.dept ? ` / ${u.dept}` : ''})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>

                      {/* 차년도 ➔ 매핑 (활성화 시 노출) */}
                      {showNextYear && (
                        <>
                          <td className="py-2 px-1 text-center text-indigo-400 font-bold">
                            ➔
                          </td>

                          {/* 2027년 차년도 시설명 입력창 */}
                          <td className="py-2 px-3 bg-indigo-50/30">
                            <Input
                              value={fac.nextYearName ?? fac.name}
                              onChange={(e) => handleNextYearNameChange(fac.id, e.target.value)}
                              placeholder={t('c.settings.FacilitiesOrgTab.38')}
                              className="h-7 text-xs bg-white border-indigo-200 font-semibold focus-visible:ring-indigo-400"
                            />
                          </td>

                          {/* 2027년 차년도 담당 교사 (인수자 선택) */}
                          <td className="py-2 px-3 bg-indigo-50/30">
                            <Select
                              value={fac.nextYearTeacherEmail || 'UNASSIGNED'}
                              onValueChange={(val) =>
                                handleNextYearTeacherChange(fac.id, val === 'UNASSIGNED' ? '' : val)
                              }
                            >
                              <SelectTrigger className="h-7 text-xs bg-white border-indigo-200 text-indigo-950 font-semibold">
                                <SelectValue placeholder={t('c.settings.FacilitiesOrgTab.39')}>
                                  {fac.nextYearTeacherName ? (
                                    <span className="font-bold text-indigo-800 flex items-center gap-1">
                                      <UserCheck className="w-3 h-3 text-indigo-600" />
                                      {fac.nextYearTeacherName}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-normal">{t('c.settings.FacilitiesOrgTab.40')}</span>
                                  )}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent className="max-h-64">
                                <SelectItem value="UNASSIGNED" className="text-slate-400">
                                  {t('c.settings.FacilitiesOrgTab.40')}
                                </SelectItem>
                                {users.map((u) => (
                                  <SelectItem key={u.email} value={u.email}>
                                    {u.name} ({u.role || t('ui.role.교사')}{u.dept ? ` / ${u.dept}` : ''})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                        </>
                      )}

                      {/* 위치 */}
                      <td className="py-2 px-3 text-slate-500 text-[11px]">
                        {fac.location || '-'}
                      </td>

                      {/* 관리 버튼 */}
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEditModal(fac)}
                            className="h-6 w-6 text-slate-500 hover:text-slate-900"
                            title={t('c.teacher.homeroom.class_management.HomeworkTabContent.26')}
                          >
                            <Edit3 className="w-3 h-3" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(fac.id, fac.fullName || fac.name)}
                            className="h-6 w-6 text-rose-400 hover:text-rose-600 hover:bg-rose-50"
                            title={t('delete')}
                          >
                            <Trash2 className="w-3 h-3" />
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

      {/* 5. 개별 시설 추가 및 수정 모달 다이얼로그 */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Building2 className="w-5 h-5 text-[#0E6EB8]" />
              <span>
                {editingFacility?.id ? t('c.settings.FacilitiesOrgTab.41') : t('c.settings.FacilitiesOrgTab.42')}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {t('c.settings.FacilitiesOrgTab.43')}
            </DialogDescription>
          </DialogHeader>

          {editingFacility && (
            <div className="space-y-3.5 py-2">
              {/* 구분 선택 */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">{t('c.settings.FacilitiesOrgTab.44')}</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'classroom', label: t('c.settings.FacilitiesOrgTab.45') },
                    { id: 'special', label: t('c.safety.inspection.InspectionGridTable.1') },
                    { id: 'common', label: t('c.handover.fixture.FixtureHandoverEditor.59') },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setEditingFacility((p) => ({
                          ...p,
                          category: cat.id as SchoolFacilityCategory,
                        }))
                      }
                      className={`py-1.5 text-xs font-bold rounded-lg border transition-all ${
                        editingFacility.category === cat.id
                          ? 'bg-[#0E6EB8] text-white border-[#0E6EB8]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 일반학급일 때 학년/반 입력 */}
              {editingFacility.category === 'classroom' && (
                <div className="grid grid-cols-2 gap-3 p-2.5 bg-blue-50/50 rounded-xl border border-blue-200">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-blue-950">{t('c.settings.FacilitiesOrgTab.46')}</Label>
                    <Select
                      value={String(editingFacility.grade || 1)}
                      onValueChange={(val) =>
                        setEditingFacility((p) => ({
                          ...p,
                          grade: Number(val),
                          name: `${p?.classNum || 1}반`,
                          fullName: `${val}학년 ${p?.classNum || 1}반`,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6].map((g) => (
                          <SelectItem key={g} value={String(g)}>
                            {t('p.field_trip_registry.10', { g })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-blue-950">{t('c.settings.FacilitiesOrgTab.49')}</Label>
                    <Select
                      value={String(editingFacility.classNum || 1)}
                      onValueChange={(val) =>
                        setEditingFacility((p) => ({
                          ...p,
                          classNum: Number(val),
                          name: `${val}반`,
                          fullName: `${p?.grade || 1}학년 ${val}반`,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
                          <SelectItem key={c} value={String(c)}>
                            {t('c.pe.AiIntelligenceCenterDialog.24', { c })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {/* 시설명 (특별실/공용실일 때) */}
              {editingFacility.category !== 'classroom' && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700">{t('c.settings.FacilitiesOrgTab.52')}</Label>
                  <Input
                    value={editingFacility.name || ''}
                    onChange={(e) =>
                      setEditingFacility((p) => ({
                        ...p,
                        name: e.target.value,
                        fullName: e.target.value,
                      }))
                    }
                    placeholder={t('c.settings.FacilitiesOrgTab.53')}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
              )}

              {/* 위치 및 순서 */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700">{t('c.settings.FacilitiesOrgTab.54')}</Label>
                  <Input
                    value={editingFacility.location || ''}
                    onChange={(e) => setEditingFacility((p) => ({ ...p, location: e.target.value }))}
                    placeholder={t('c.settings.FacilitiesOrgTab.55')}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold text-slate-700">{t('c.settings.FacilitiesOrgTab.56')}</Label>
                  <Input
                    type="number"
                    value={editingFacility.order || 100}
                    onChange={(e) =>
                      setEditingFacility((p) => ({ ...p, order: Number(e.target.value) }))
                    }
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
              </div>

              {/* 2026년 당해년도 담당 교사 */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-slate-700">
                  {t('c.settings.FacilitiesOrgTab.57', { currentYear })}
                </Label>
                <Select
                  value={editingFacility.assignedTeacherEmail || 'UNASSIGNED'}
                  onValueChange={(val) => {
                    const u = users.find((x) => x.email.toLowerCase() === val.toLowerCase());
                    setEditingFacility((p) => ({
                      ...p,
                      assignedTeacherEmail: u?.email || '',
                      assignedTeacherName: u?.name || '',
                      assignedTeacherRole: u?.role || '교사',
                    }));
                  }}
                >
                  <SelectTrigger className="h-8 text-xs bg-white border-slate-300">
                    <SelectValue placeholder={t('c.handover.next_year_roster.AssigneePicker.1')}>
                      {editingFacility.assignedTeacherName ? (
                        <span className="font-bold text-slate-900">
                          {editingFacility.assignedTeacherName}
                        </span>
                      ) : (
                        <span className="text-slate-400">{t('ui.not_selected')}</span>
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    <SelectItem value="UNASSIGNED">{t('c.settings.FacilitiesOrgTab.37')}</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.email} value={u.email}>
                        {u.name} ({u.role || t('ui.role.교사')}{u.dept ? ` / ${u.dept}` : ''})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 차년도 매핑 섹션 */}
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                <div className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{t('c.settings.FacilitiesOrgTab.58', { nextYear })}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-indigo-900">
                      {t('c.settings.FacilitiesOrgTab.59', { nextYear })}
                    </Label>
                    <Input
                      value={editingFacility.nextYearName || ''}
                      onChange={(e) =>
                        setEditingFacility((p) => ({ ...p, nextYearName: e.target.value }))
                      }
                      placeholder={editingFacility.fullName || t('c.settings.FacilitiesOrgTab.60')}
                      className="h-7 text-xs bg-white border-indigo-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-indigo-900">
                      {t('c.settings.FacilitiesOrgTab.33', { nextYear })}
                    </Label>
                    <Select
                      value={editingFacility.nextYearTeacherEmail || 'UNASSIGNED'}
                      onValueChange={(val) => {
                        const u = users.find((x) => x.email.toLowerCase() === val.toLowerCase());
                        setEditingFacility((p) => ({
                          ...p,
                          nextYearTeacherEmail: u?.email || '',
                          nextYearTeacherName: u?.name || '',
                        }));
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-white border-indigo-200 text-indigo-950">
                        <SelectValue placeholder={t('c.settings.FacilitiesOrgTab.61')}>
                          {editingFacility.nextYearTeacherName ? (
                            <span className="font-bold">{editingFacility.nextYearTeacherName}</span>
                          ) : (
                            <span className="text-slate-400">{t('c.pe.TournamentManagement.11')}</span>
                          )}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-h-52">
                        <SelectItem value="UNASSIGNED">{t('c.settings.FacilitiesOrgTab.40')}</SelectItem>
                        {users.map((u) => (
                          <SelectItem key={u.email} value={u.email}>
                            {u.name} ({u.role || t('ui.role.교사')})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsFormOpen(false)}
              className="h-8 text-xs"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={handleSaveIndividualModal}
              className="h-8 text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              {t('c.pe.TournamentManagement.50')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
