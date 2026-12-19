'use client';

import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { HandoverAdminModal } from '@/components/handover/HandoverAdminModal';
import { CustomFeatureRequestManagerModal } from '@/components/custom-duty/CustomFeatureRequestManagerModal';
import { onCustomFeatureRequestsUpdate, getCustomDutyHref, isBuiltInOrExcludedDutyName } from '@/lib/services/customDutyService';
import type { CustomFeatureUpgradeRequest } from '@/lib/types/customDuty';
import { FileSpreadsheet, Layers } from 'lucide-react';
import {
  Briefcase,
  Building2,
  Download,
  ExternalLink,
  FileUp,
  Folder,
  FolderKanban,
  GraduationCap,
  HardDrive,
  Info,
  Loader2,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
  GitPullRequest,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectSeparator,
} from '@/components/ui/select';
import { TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { syncAllUsersToOrgStructure } from '@/lib/services/userService';
import { buildDepartmentSyncPlans } from '@/lib/drive/deptFolderMapping';
import { SearchableUserSelect, DEFAULT_ROLE_PERMISSIONS } from '../settings-modal';
import type { OrgStructure, UserProfile, CustomDutyRole, DutyRolePermission, GoogleDriveConfig } from '@/lib/types';
import { FacilitiesOrgTab } from './FacilitiesOrgTab';
import { School } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

export type OrgSubTab = 'leadership' | 'duties' | 'grades' | 'departments' | 'facilities';

interface DuplicatePendingRow {
  grade: string;
  class: string;
  isHead: boolean;
  candidates: UserProfile[];
}

interface NewHomeroomState {
  grade: string;
  class: string;
  email: string;
  isGradeHead: boolean;
  roleType: 'homeroom' | 'subject';
}

/**
 * "조직도 설정" 탭 (학교 리더십 / 업무 담당 설정 / 학년별 담임 및 교과 / 부서 관리).
 *
 * settings-modal.tsx의 TabsContent(value="org") 블록을 그대로 옮긴 것으로,
 * org 상태와 저장/추가/삭제 로직은 전부 부모(SettingsModal)에 남아 있고
 * 이 컴포넌트는 순수하게 마크업만 담당한다 (동작 변경 없음). 프롭 이름을
 * 원래 지역 변수/핸들러 이름과 동일하게 맞춰, JSX 본문은 원본과 동일하다.
 */
export interface OrgSettingsTabProps {
  org: OrgStructure;
  setOrg: Dispatch<SetStateAction<OrgStructure>>;
  orgSubTab: OrgSubTab;
  setOrgSubTab: (tab: OrgSubTab) => void;

  users: UserProfile[];
  facultyUsers: UserProfile[];
  toast: (opts: { title?: string; description?: string; variant?: 'destructive' }) => void;

  updateAndSaveOrg: (updater: (prev: OrgStructure) => OrgStructure, successMessage?: string) => void;
  handleOrgSave: () => void;
  isSaving: boolean;

  // 학년별 담임/교과
  selectedGradeView: string;
  setSelectedGradeView: (value: string) => void;
  newHomeroom: NewHomeroomState;
  setNewHomeroom: (updater: NewHomeroomState | ((prev: NewHomeroomState) => NewHomeroomState)) => void;
  newSubjectCategoryName: string;
  setNewSubjectCategoryName: (value: string) => void;
  handleHomeroomFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleHomeroomUpload: () => void;
  handleDownloadHomeroomTemplate: () => void;
  selectedHomeroomFile: File | null;
  isUploading: boolean;
  duplicatePendingRows: DuplicatePendingRow[];
  setDuplicatePendingRows: (rows: DuplicatePendingRow[]) => void;
  duplicateResolvedEmails: { [key: string]: string };
  setDuplicateResolvedEmails: (updater: { [key: string]: string } | ((prev: { [key: string]: string }) => { [key: string]: string })) => void;
  handleResolveDuplicates: () => void;

  // 업무 담당 설정
  newCustomDutyRoleName: string;
  setNewCustomDutyRoleName: (value: string) => void;
  newCustomDutyDept: string;
  setNewCustomDutyDept: (value: string) => void;
  openPermissionModal: (roleKey: string, roleName: string, permissions?: DutyRolePermission) => void;

  // 부서 관리
  selectedDeptId: string;
  setSelectedDeptId: (value: string) => void;
  newDeptName: string;
  setNewDeptName: (value: string) => void;
  addDepartment: () => void;
  deleteDepartment: (id: string) => void;
  updateDeptHead: (deptId: string, email: string) => void;
  addDeptMember: (deptId: string, email: string) => void;
  removeDeptMember: (deptId: string, email: string) => void;
  assignDutyToMember: (dutyKeyOrId: string, email: string) => void;
  createAndAssignCustomDuty: (roleName: string, deptName: string, email?: string) => void;
  removeDutyFromMember: (dutyKeyOrId: string, email: string) => void;
  handleDeptFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleDeptUpload: () => void;
  handleDownloadDeptTemplate: () => void;
  selectedDeptFile: File | null;

  // Google Drive 부서 폴더 동기화
  googleDriveConfig?: GoogleDriveConfig;
  selectedAcademicYear?: string;
  setSelectedAcademicYear?: (value: string) => void;
  academicYearOptions?: string[];
  isSyncingFolders?: boolean;
  onSyncDepartmentFolders?: (targetDeptNames?: string[], academicYear?: string) => Promise<void>;
  autoOpenFeatureRequests?: boolean;
  onConsumedAutoOpenFeatureRequests?: () => void;
}

export function OrgSettingsTab({
  org,
  setOrg,
  orgSubTab,
  setOrgSubTab,
  users,
  facultyUsers,
  toast,
  updateAndSaveOrg,
  handleOrgSave,
  isSaving,
  selectedGradeView,
  setSelectedGradeView,
  newHomeroom,
  setNewHomeroom,
  newSubjectCategoryName,
  setNewSubjectCategoryName,
  handleHomeroomFileSelect,
  handleHomeroomUpload,
  handleDownloadHomeroomTemplate,
  selectedHomeroomFile,
  isUploading,
  duplicatePendingRows,
  setDuplicatePendingRows,
  duplicateResolvedEmails,
  setDuplicateResolvedEmails,
  handleResolveDuplicates,
  newCustomDutyRoleName,
  setNewCustomDutyRoleName,
  newCustomDutyDept,
  setNewCustomDutyDept,
  openPermissionModal,
  selectedDeptId,
  setSelectedDeptId,
  newDeptName,
  setNewDeptName,
  addDepartment,
  deleteDepartment,
  updateDeptHead,
  addDeptMember,
  removeDeptMember,
  assignDutyToMember,
  createAndAssignCustomDuty,
  removeDutyFromMember,
  handleDeptFileSelect,
  handleDeptUpload,
  handleDownloadDeptTemplate,
  selectedDeptFile,
  googleDriveConfig,
  selectedAcademicYear,
  setSelectedAcademicYear,
  academicYearOptions,
  isSyncingFolders = false,
  onSyncDepartmentFolders,
  autoOpenFeatureRequests = false,
  onConsumedAutoOpenFeatureRequests,
}: OrgSettingsTabProps) {
  const { t } = useTranslation();
  const { profile: currentProfile } = useAuth();
  const [isHandoverAdminModalOpen, setIsHandoverAdminModalOpen] = useState(false);
  const [isFeatureRequestsModalOpen, setIsFeatureRequestsModalOpen] = useState(false);
  const [customFeatureRequests, setCustomFeatureRequests] = useState<CustomFeatureUpgradeRequest[]>([]);

  useEffect(() => {
    const unsub = onCustomFeatureRequestsUpdate((list) => setCustomFeatureRequests(list));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (autoOpenFeatureRequests) {
      setIsFeatureRequestsModalOpen(true);
      onConsumedAutoOpenFeatureRequests?.();
    }
  }, [autoOpenFeatureRequests, onConsumedAutoOpenFeatureRequests]);

  const pendingFeatureRequestCount = useMemo(
    () => customFeatureRequests.filter((r) => r.status === 'pending').length,
    [customFeatureRequests]
  );

  // ─── 부서 관리: 귀임 교원 지정 모드 (부장·부원 카드에 [귀임] 체크 노출) ───
  const [returningMode, setReturningMode] = useState(false);
  // 이미 지정된 귀임 교원이 있으면 체크 칸을 바로 보여 준다
  const hasReturning = (org.returningTeacherEmails || []).length > 0;
  useEffect(() => { if (hasReturning) setReturningMode(true); }, [hasReturning]);

  // ─── 부서 관리: Google Drive 동기화 범위 선택 상태 ('__ALL__' = 전체 부서, 그 외 = 특정 부서명) ───
  const [driveSyncScope, setDriveSyncScope] = useState<string>('__ALL__');

  const plannedDeptFolders = useMemo(() => buildDepartmentSyncPlans(org), [org]);
  const fallbackAcademicYear = useMemo(() => {
    const now = new Date();
    return String(now.getMonth() + 1 >= 3 ? now.getFullYear() : now.getFullYear() - 1);
  }, []);
  const activeSyncYear = selectedAcademicYear || fallbackAcademicYear;
  const currentYearDriveFolders = googleDriveConfig?.yearlyFolders?.[activeSyncYear];

  const activeDept = useMemo(() => {
    if (!org.departments || org.departments.length === 0) return null;
    return org.departments.find(d => d.id === selectedDeptId) || org.departments[0];
  }, [org.departments, selectedDeptId]);

  // 귀임 교원(올해 학교를 떠나는 교원) 지정/해제 — 인계서 작성 시 한국 주소·원소속·재직기간 기재 항목이 추가됨
  const isReturningEmail = (email?: string | null) => {
    const key = (email || '').trim().toLowerCase();
    return Boolean(key) && (org.returningTeacherEmails || []).some(e => (e || '').trim().toLowerCase() === key);
  };
  const toggleReturningTeacher = (email: string, checked: boolean) => {
    const key = (email || '').trim().toLowerCase();
    if (!key) return;
    setOrg(prev => {
      const rest = (prev.returningTeacherEmails || []).filter(e => (e || '').trim().toLowerCase() !== key);
      return { ...prev, returningTeacherEmails: checked ? [...rest, key] : rest };
    });
  };
  const renderReturningCheckbox = (email?: string | null, idSuffix?: string) => {
    if (!returningMode || !email) return null;
    const checked = isReturningEmail(email);
    const id = `returning-${idSuffix || email}`;
    return (
      <label
        htmlFor={id}
        className={`inline-flex items-center gap-1 shrink-0 cursor-pointer select-none rounded border px-1 py-0 text-[10px] font-bold ${
          checked ? 'bg-sky-100 border-sky-400 text-sky-800' : 'bg-white border-slate-300 text-slate-500'
        }`}
        title={t('c.settings.OrgSettingsTab.2')}
      >
        <input
          type="checkbox"
          id={id}
          checked={checked}
          onChange={(e) => toggleReturningTeacher(email, e.target.checked)}
          className="w-3 h-3 rounded border-sky-400 text-sky-600 cursor-pointer"
        />
        {t('c.settings.OrgSettingsTab.1')}
      </label>
    );
  };

  return (
    <TabsContent value="org" className="flex-1 min-h-0 mt-0 data-[state=active]:flex flex-col">
      {/* 상단 3개 하위 서브탭 네비게이션 */}
      <div className="shrink-0 px-6 pt-3.5 pb-2.5 border-b bg-slate-50/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/80 rounded-xl border border-slate-300/60">
            <button
              type="button"
              onClick={() => setOrgSubTab('leadership')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                orgSubTab === 'leadership'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              {t('c.settings.OrgSettingsTab.3')}
            </button>
            <button
              type="button"
              onClick={() => setOrgSubTab('duties')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                orgSubTab === 'duties'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              {t('c.settings.OrgSettingsTab.4')}
            </button>
            <button
              type="button"
              onClick={() => setOrgSubTab('grades')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                orgSubTab === 'grades'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              {t('c.settings.OrgSettingsTab.5')}
            </button>
            <button
              type="button"
              onClick={() => setOrgSubTab('departments')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                orgSubTab === 'departments'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              {t('c.settings.OrgSettingsTab.6')}
            </button>
            <button
              type="button"
              onClick={() => setOrgSubTab('facilities')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                orgSubTab === 'facilities'
                  ? 'bg-white text-[#0E6EB8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <School className="w-3.5 h-3.5" />
              {t('c.settings.OrgSettingsTab.7')}
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs font-bold text-indigo-700 bg-white hover:bg-indigo-50 border-indigo-200 shrink-0"
            onClick={async () => {
              toast({ title: t('c.settings.OrgSettingsTab.9'), description: t('c.settings.OrgSettingsTab.10') });
              const syncRes = await syncAllUsersToOrgStructure();
              if (syncRes.success && syncRes.updatedOrg) {
                setOrg(syncRes.updatedOrg);
                toast({ title: t('c.settings.OrgSettingsTab.11'), description: syncRes.message || t('c.settings.OrgSettingsTab.12') });
              } else {
                toast({ variant: 'destructive', title: t('c.settings_modal.117'), description: syncRes.message });
              }
            }}
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1 text-indigo-600" />
            {t('c.settings.OrgSettingsTab.8')}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-3">
        {/* ========================================================================= */}
        {/* 1. 하위 탭: 학교 리더십                                                   */}
        {/* ========================================================================= */}
        {orgSubTab === 'leadership' && (
          <div className="space-y-4">
            {/* 학교 리더십 (교장, 교감, 행정실장, 교무부장) */}
            <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <h4 className="font-bold text-base text-slate-900">{t('c.settings.OrgSettingsTab.13')}</h4>
                </div>
                <span className="text-xs text-slate-400">{t('c.settings.OrgSettingsTab.14')}</span>
              </div>

              <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-2.5 text-xs text-amber-900 flex items-start gap-2 shadow-2xs">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>{t('c.settings.OrgSettingsTab.17')}</strong> {' '}{t('c.settings.OrgSettingsTab.15')}{' '} <strong>{t('c.settings.OrgSettingsTab.18')}</strong>{t('c.settings.OrgSettingsTab.16')}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                {/* 1. 학교장 (교장) */}
                <div className="space-y-2 p-3 rounded-xl bg-slate-50/80 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      {t('c.settings.OrgSettingsTab.19')}
                    </Label>
                    <span className="text-[10px] text-slate-400 font-medium">{t('c.settings.OrgSettingsTab.20')}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.21')}</span>
                    <SearchableUserSelect
                      users={facultyUsers}
                      value={org.principal}
                      onSelect={(val) => {
                        const selected = facultyUsers.find(u => u.email.toLowerCase() === val.toLowerCase());
                        updateAndSaveOrg(p => ({
                          ...p,
                          principal: val,
                          principalName: selected?.name || p.principalName || ''
                        }), t('c.settings.OrgSettingsTab.22'));
                      }}
                      placeholder={t('ui.not_selected')}
                      allowUnassign={true}
                      unassignLabel={t('c.settings.FacilitiesOrgTab.37')}
                      triggerClassName="h-8 text-xs bg-white"
                      panelWidthClass="w-64"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-600 font-semibold">{t('c.settings.OrgSettingsTab.23')}</span>
                    <Input
                      placeholder={t('c.settings.OrgSettingsTab.24')}
                      value={org.principalName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOrg(p => ({ ...p, principalName: val }));
                      }}
                      onBlur={(e) => {
                        updateAndSaveOrg(p => ({ ...p, principalName: e.target.value.trim() }), t('c.settings.OrgSettingsTab.25'));
                      }}
                      className="h-8 text-xs bg-white border-slate-300 focus-visible:border-indigo-400"
                    />
                  </div>
                </div>

                {/* 2. 교감 */}
                <div className="space-y-2 p-3 rounded-xl bg-slate-50/80 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-800">{t('ui.role.교감')}</Label>
                    <span className="text-[10px] text-slate-400 font-medium">{t('c.settings.OrgSettingsTab.26')}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.21')}</span>
                    <SearchableUserSelect
                      users={facultyUsers}
                      value={org.vicePrincipal}
                      onSelect={(val) => {
                        const selected = facultyUsers.find(u => u.email.toLowerCase() === val.toLowerCase());
                        updateAndSaveOrg(p => ({
                          ...p,
                          vicePrincipal: val,
                          vicePrincipalName: selected?.name || p.vicePrincipalName || ''
                        }), t('c.settings.OrgSettingsTab.27'));
                      }}
                      placeholder={t('ui.not_selected')}
                      allowUnassign={true}
                      unassignLabel={t('c.settings.FacilitiesOrgTab.37')}
                      triggerClassName="h-8 text-xs bg-white"
                      panelWidthClass="w-64"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-600 font-semibold">{t('c.settings.OrgSettingsTab.28')}</span>
                    <Input
                      placeholder={t('c.settings.OrgSettingsTab.29')}
                      value={org.vicePrincipalName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOrg(p => ({ ...p, vicePrincipalName: val }));
                      }}
                      onBlur={(e) => {
                        updateAndSaveOrg(p => ({ ...p, vicePrincipalName: e.target.value.trim() }), t('c.settings.OrgSettingsTab.30'));
                      }}
                      className="h-8 text-xs bg-white border-slate-300 focus-visible:border-indigo-400"
                    />
                  </div>
                </div>

                {/* 3. 행정실장 */}
                <div className="space-y-2 p-3 rounded-xl bg-amber-50/50 border border-amber-200/80">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-amber-950 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-amber-600" />
                      {t('ui.role.행정실장')}
                    </Label>
                    <span className="text-[10px] text-amber-700 font-semibold">{t('c.settings.OrgSettingsTab.31')}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.21')}</span>
                    <SearchableUserSelect
                      users={facultyUsers}
                      value={org.administrativeHead}
                      onSelect={(val) => {
                        const selected = facultyUsers.find(u => u.email.toLowerCase() === val.toLowerCase());
                        updateAndSaveOrg(p => ({
                          ...p,
                          administrativeHead: val,
                          administrativeHeadName: selected?.name || p.administrativeHeadName || ''
                        }), t('c.settings.OrgSettingsTab.32'));
                      }}
                      placeholder={t('ui.not_selected')}
                      allowUnassign={true}
                      unassignLabel={t('c.settings.FacilitiesOrgTab.37')}
                      triggerClassName="h-8 text-xs bg-white"
                      panelWidthClass="w-64"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-amber-950 font-semibold">{t('c.settings.OrgSettingsTab.23')}</span>
                    <Input
                      placeholder={t('c.settings.OrgSettingsTab.33')}
                      value={org.administrativeHeadName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOrg(p => ({ ...p, administrativeHeadName: val }));
                      }}
                      onBlur={(e) => {
                        updateAndSaveOrg(p => ({ ...p, administrativeHeadName: e.target.value.trim() }), t('c.settings.OrgSettingsTab.34'));
                      }}
                      className="h-8 text-xs bg-white border-amber-300 focus-visible:border-amber-500"
                    />
                  </div>
                </div>

                {/* 4. 교무부장 */}
                <div className="space-y-2 p-3 rounded-xl bg-indigo-50/40 border border-indigo-200/80">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-indigo-950">{t('ui.role.교무부장')}</Label>
                    <span className="text-[10px] text-indigo-700 font-semibold">{t('c.settings.OrgSettingsTab.35')}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.21')}</span>
                    <SearchableUserSelect
                      users={facultyUsers}
                      value={org.academicHead}
                      onSelect={(val) => {
                        const selected = facultyUsers.find(u => u.email.toLowerCase() === val.toLowerCase());
                        updateAndSaveOrg(p => ({
                          ...p,
                          academicHead: val,
                          academicHeadName: selected?.name || p.academicHeadName || ''
                        }), t('c.settings.OrgSettingsTab.36'));
                      }}
                      placeholder={t('ui.not_selected')}
                      allowUnassign={true}
                      unassignLabel={t('c.settings.FacilitiesOrgTab.37')}
                      triggerClassName="h-8 text-xs bg-white border-indigo-200"
                      panelWidthClass="w-64"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-indigo-950 font-semibold">{t('c.settings.OrgSettingsTab.28')}</span>
                    <Input
                      placeholder={t('c.settings.OrgSettingsTab.37')}
                      value={org.academicHeadName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOrg(p => ({ ...p, academicHeadName: val }));
                      }}
                      onBlur={(e) => {
                        updateAndSaveOrg(p => ({ ...p, academicHeadName: e.target.value.trim() }), t('c.settings.OrgSettingsTab.38'));
                      }}
                      className="h-8 text-xs bg-white border-indigo-300 focus-visible:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. 하위 탭: 업무 담당 설정                                                */}
        {/* ========================================================================= */}
        {orgSubTab === 'duties' && (
          <div className="space-y-4">
            {/* 새 업무 담당 직책 추가 바 (소속 부서 선택 연동) */}
            <div className="flex flex-col gap-2.5 p-3.5 bg-indigo-50/50 rounded-xl border border-indigo-100 shadow-2xs">
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-indigo-950 flex items-center gap-1">
                    <PlusCircle className="w-3.5 h-3.5 text-indigo-600" />
                    {t('c.settings.OrgSettingsTab.39')}
                  </span>
                  <p className="text-[11px] text-indigo-700">{t('c.settings.OrgSettingsTab.40')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
                  <Input
                    placeholder={t('c.settings.OrgSettingsTab.41')}
                    value={newCustomDutyRoleName}
                    onChange={e => setNewCustomDutyRoleName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (!newCustomDutyRoleName.trim()) return;
                        const newRole: CustomDutyRole = {
                          id: Date.now().toString(),
                          roleName: newCustomDutyRoleName.trim(),
                          deptName: newCustomDutyDept !== 'unassigned' ? newCustomDutyDept : undefined,
                          teacherEmails: []
                        };
                        updateAndSaveOrg(p => ({ ...p, customDutyRoles: [...(p.customDutyRoles || []), newRole] }), t('c.settings.OrgSettingsTab.42', { roleName: newRole.roleName }));
                        setNewCustomDutyRoleName('');
                      }
                    }}
                    className="h-8 text-xs bg-white border-indigo-200 w-44 sm:w-52"
                  />

                  {/* 소속 부서 선택 드롭다운 */}
                  <Select value={newCustomDutyDept} onValueChange={setNewCustomDutyDept}>
                    <SelectTrigger className="h-8 text-xs bg-white border-indigo-200 w-36">
                      <SelectValue placeholder={t('c.teacher.disease.StaffDiseaseForm.32')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned" className="text-xs font-semibold text-slate-500">{t('c.settings.OrgSettingsTab.43')}</SelectItem>
                      {(org.departments || []).map(d => (
                        <SelectItem key={d.id} value={d.name} className="text-xs font-medium">
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (!newCustomDutyRoleName.trim()) {
                        toast({ variant: 'destructive', title: t('c.settings.OrgSettingsTab.45'), description: t('c.settings.OrgSettingsTab.46') });
                        return;
                      }
                      const newRole: CustomDutyRole = {
                        id: Date.now().toString(),
                        roleName: newCustomDutyRoleName.trim(),
                        deptName: newCustomDutyDept !== 'unassigned' ? newCustomDutyDept : undefined,
                        teacherEmails: []
                      };
                      updateAndSaveOrg(p => ({ ...p, customDutyRoles: [...(p.customDutyRoles || []), newRole] }), `"${newRole.roleName}" 직책이 추가되었습니다.`);
                      setNewCustomDutyRoleName('');
                    }}
                    className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
                  >
                    <PlusCircle className="w-3.5 h-3.5 mr-1" />
                    {t('c.settings.OrgSettingsTab.44')}
                  </Button>
                </div>
              </div>

              {/* 추천 업무 직책 빠른 추가 칩 */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-indigo-100/70">
                <span className="text-[11px] text-indigo-900 font-bold flex items-center gap-1 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  {t('c.settings.OrgSettingsTab.47')}
                </span>
                {[
                  { name: '학년 말 인수인계', highlight: true, desc: t('c.settings.OrgSettingsTab.48') },
                  { name: '안전지도 담당자', highlight: true, desc: t('c.settings.OrgSettingsTab.49') },
                  { name: '영재교육 담당자', highlight: false, desc: t('c.settings.OrgSettingsTab.51') },
                  { name: '정보보안 담당자', highlight: false, desc: t('c.settings.OrgSettingsTab.53') },
                  { name: '학적/출결 담당자', highlight: false, desc: t('c.settings.OrgSettingsTab.55') },
                ].map((preset) => {
                  const isAlreadyAdded = (org.customDutyRoles || []).some(r => r.roleName === preset.name);
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      disabled={isAlreadyAdded}
                      onClick={() => {
                        if (isAlreadyAdded) return;
                        const newRole: CustomDutyRole = {
                          id: Date.now().toString(),
                          roleName: preset.name,
                          deptName: newCustomDutyDept !== 'unassigned' ? newCustomDutyDept : undefined,
                          teacherEmails: [],
                          permissions: preset.name === '안전지도 담당자' 
                            ? { features: ['safety_admin'], documents: ['doc_absence', 'doc_fieldtrip'] } 
                            : { features: [], documents: [] }
                        };
                        updateAndSaveOrg(
                          p => ({ ...p, customDutyRoles: [...(p.customDutyRoles || []), newRole] }),
                          `"${newRole.roleName}" 직책이 추가되었습니다.`
                        );
                        toast({
                          title: t('c.settings.OrgSettingsTab.56'),
                          description: t('c.settings.OrgSettingsTab.57', { name: preset.name }),
                        });
                      }}
                      className={cn(
                        "text-[10px] sm:text-[11px] px-2.5 py-1 rounded-lg font-bold transition-all border flex items-center gap-1 cursor-pointer",
                        isAlreadyAdded
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60"
                          : preset.highlight
                            ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300 shadow-2xs font-black animate-pulse"
                            : "bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200 hover:border-indigo-300"
                      )}
                      title={isAlreadyAdded ? t('c.settings.OrgSettingsTab.58') : preset.desc}
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>{preset.name}</span>
                      {isAlreadyAdded && <span className="text-[9px] text-slate-400 font-normal">{t('c.settings.OrgSettingsTab.59')}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 학년 말 인수인계 및 교원 업무 분장 대시보드 바로가기 바 */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 bg-gradient-to-r from-indigo-50/90 via-sky-50/50 to-indigo-50/90 rounded-xl border border-indigo-200 shadow-2xs">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                  {t('c.settings.OrgSettingsTab.60')}
                </span>
                <p className="text-[11px] text-indigo-800">
                  {t('c.settings.OrgSettingsTab.61')}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsFeatureRequestsModalOpen(true)}
                  className="h-8 text-xs font-bold bg-white hover:bg-indigo-50 border-indigo-300 text-indigo-800 shadow-2xs gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{t('c.settings.OrgSettingsTab.62')}</span>
                  {pendingFeatureRequestCount > 0 && (
                    <Badge className="bg-rose-600 text-white text-[9px] px-1.5 py-0 font-extrabold">
                      {pendingFeatureRequestCount}
                    </Badge>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsHandoverAdminModalOpen(true)}
                  className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs gap-1"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t('c.settings.OrgSettingsTab.63')}</span>
                </Button>
              </div>
            </div>

                  {/* 기본 업무 직책 카드 그리드 (소속 부서 지정 + 권한 설정) */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    {[
                      {
                        key: 'pe',
                        title: t('c.settings.OrgSettingsTab.64'),
                        colorClass: 'text-indigo-700',
                        borderClass: 'border-indigo-200',
                        bgClass: 'bg-indigo-50/40',
                        badgeClass: 'bg-indigo-100 text-indigo-800',
                        href: '/teacher/pe',
                      },
                      {
                        key: 'health',
                        title: t('c.settings.OrgSettingsTab.65'),
                        colorClass: 'text-emerald-800',
                        borderClass: 'border-emerald-200',
                        bgClass: 'bg-emerald-50/40',
                        badgeClass: 'bg-emerald-100 text-emerald-800',
                        href: '/teacher/health',
                      },
                      {
                        key: 'safety',
                        title: t('c.settings.OrgSettingsTab.66'),
                        colorClass: 'text-rose-800',
                        borderClass: 'border-rose-200',
                        bgClass: 'bg-rose-50/40',
                        badgeClass: 'bg-rose-100 text-rose-800',
                        href: '/teacher/safety',
                      },
                      {
                        key: 'afterschool',
                        title: t('c.settings.OrgSettingsTab.67'),
                        colorClass: 'text-violet-700',
                        borderClass: 'border-violet-200',
                        bgClass: 'bg-violet-50/40',
                        badgeClass: 'bg-violet-100 text-violet-800',
                        href: '/teacher/afterschool',
                      },
                      {
                        key: 'bus',
                        title: t('c.settings.OrgSettingsTab.68'),
                        colorClass: 'text-amber-700',
                        borderClass: 'border-amber-200',
                        bgClass: 'bg-amber-50/40',
                        badgeClass: 'bg-amber-100 text-amber-800',
                        href: '/teacher/bus',
                      },
                      {
                        key: 'system',
                        title: t('c.settings.OrgSettingsTab.69'),
                        colorClass: 'text-sky-700',
                        borderClass: 'border-sky-200',
                        bgClass: 'bg-sky-50/40',
                        badgeClass: 'bg-sky-100 text-sky-800',
                      },
                      {
                        key: 'special',
                        title: t('c.settings.OrgSettingsTab.70'),
                        colorClass: 'text-teal-800',
                        borderClass: 'border-teal-200',
                        bgClass: 'bg-teal-50/40',
                        badgeClass: 'bg-teal-100 text-teal-800',
                        href: getCustomDutyHref('특수교육 / 도움반'),
                      },
                      {
                        key: 'librarian',
                        title: '사서교사',
                        colorClass: 'text-slate-800',
                        borderClass: 'border-slate-200',
                        bgClass: 'bg-slate-50/40',
                        badgeClass: 'bg-slate-100 text-slate-800',
                        href: getCustomDutyHref('도서관 / 사서교사'),
                      },
                      {
                        key: 'handover',
                        title: t('c.settings.OrgSettingsTab.73'),
                        colorClass: 'text-indigo-800',
                        borderClass: 'border-indigo-300',
                        bgClass: 'bg-indigo-50/60',
                        badgeClass: 'bg-indigo-100 text-indigo-800',
                        href: '/teacher/handover',
                      },
                      {
                        key: 'graduation',
                        title: '졸업',
                        colorClass: 'text-amber-800',
                        borderClass: 'border-amber-200',
                        bgClass: 'bg-amber-50/40',
                        badgeClass: 'bg-amber-100 text-amber-800',
                        href: '/teacher/graduation',
                      },
                    ].map(item => {
                      const assignedDept = org.dutyRoleDepts?.[item.key];
                      const rolePerms = org.dutyRolePermissions?.[item.key] || DEFAULT_ROLE_PERMISSIONS[item.key] || { features: [], documents: [] };
                      const featureCount = (rolePerms.features || []).length;
                      const docCount = (rolePerms.documents || []).length;

                      return (
                        <div key={item.key} className={cn("space-y-2.5 border p-3 rounded-xl flex flex-col justify-between shadow-2xs", item.bgClass)}>
                          <div className="space-y-2">
                            {/* 헤더: 직책명 + 소속 부서 드롭다운 */}
                            <div className="flex items-center justify-between gap-1">
                              <Label className={cn("font-bold text-xs", item.colorClass)}>{item.title}</Label>
                              <Select
                                value={assignedDept || 'unassigned'}
                                onValueChange={(val) => {
                                  updateAndSaveOrg(p => {
                                    const nextDepts = { ...(p.dutyRoleDepts || {}) };
                                    if (val === 'unassigned') {
                                      delete nextDepts[item.key];
                                    } else {
                                      nextDepts[item.key] = val;
                                    }
                                    return { ...p, dutyRoleDepts: nextDepts };
                                  }, t('c.settings.OrgSettingsTab.74', { title: item.title }));
                                }}
                              >
                                <SelectTrigger className={cn("h-6 text-[10px] w-28 bg-white font-medium", item.borderClass)}>
                                  <SelectValue placeholder={t('c.teacher.disease.StaffDiseaseForm.31')} />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="unassigned" className="text-[11px]">{t('c.settings.OrgSettingsTab.75')}</SelectItem>
                                  {(org.departments || []).map(d => (
                                    <SelectItem key={d.id} value={d.name} className="text-[11px] font-medium">{d.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            {/* 소속 부서 안내 및 권한 상태 */}
                            <div className="p-2 border rounded-lg bg-white/95 space-y-1.5 min-h-[54px] shadow-2xs">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.76')}</span>
                                <span className={cn("font-bold", assignedDept && assignedDept !== 'unassigned' ? "text-indigo-700" : "text-slate-400")}>
                                  {assignedDept && assignedDept !== 'unassigned' ? assignedDept : (item.key === 'graduation' ? t('c.settings.OrgSettingsTab.77') : t('c.settings.OrgSettingsTab.43'))}
                                </span>
                              </div>

                              {/* 권한 요약 */}
                              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                                <span className="text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.78')}</span>
                                <span className="text-indigo-600 font-bold text-[10px]">
                                  {t('c.settings.OrgSettingsTab.79', { featureCount, docCount })}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* 하단 액션: 권한 설정 + 업무 관리 페이지 바로가기 */}
                          <div className="flex items-center gap-1.5 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openPermissionModal(item.key, item.title, rolePerms)}
                              className="h-7 text-xs font-bold flex-1 bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 mr-1 text-indigo-600" />
                              {t('c.settings.OrgSettingsTab.80')}
                            </Button>
                            {item.href && (
                              <Link
                                href={item.href}
                                className="h-7 px-2 text-[10px] sm:text-[11px] font-bold inline-flex items-center justify-center rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0 transition-colors"
                                title={t('c.settings.OrgSettingsTab.82')}
                              >
                                <ExternalLink className="w-3 h-3 mr-0.5 sm:mr-1 text-indigo-600" />
                                {t('c.settings.OrgSettingsTab.81')}
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 추가된 커스텀 업무 직책 카드 목록 */}
                  {(org.customDutyRoles || []).length > 0 && (
                    <div className="space-y-2 pt-2 border-t">
                      <Label className="text-xs font-bold text-slate-700">{t('c.settings.OrgSettingsTab.83', { length: (org.customDutyRoles || []).length })}</Label>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {(org.customDutyRoles || []).map(role => {
                          const rolePerms = role.permissions || { features: [], documents: [] };
                          const featureCount = (rolePerms.features || []).length;
                          const docCount = (rolePerms.documents || []).length;

                          return (
                            <div key={role.id} className="space-y-2.5 border border-indigo-200 p-3 rounded-xl bg-indigo-50/30 flex flex-col justify-between shadow-2xs">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-1">
                                  <Label className="font-bold text-xs text-indigo-900 flex items-center gap-1 truncate">
                                    <Tag className="w-3 h-3 text-indigo-600 shrink-0" />
                                    <span className="truncate">{role.roleName}</span>
                                  </Label>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <Select
                                      value={role.deptName || 'unassigned'}
                                      onValueChange={(val) => {
                                        updateAndSaveOrg(p => ({
                                          ...p,
                                          customDutyRoles: (p.customDutyRoles || []).map(r =>
                                            r.id === role.id ? { ...r, deptName: val !== 'unassigned' ? val : undefined } : r
                                          )
                                        }), t('c.settings.OrgSettingsTab.84', { roleName: role.roleName }));
                                      }}
                                    >
                                      <SelectTrigger className="h-6 text-[10px] w-28 bg-white border-indigo-200 font-medium">
                                        <SelectValue placeholder={t('c.teacher.disease.StaffDiseaseForm.31')} />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="unassigned" className="text-[11px]">{t('c.settings.OrgSettingsTab.75')}</SelectItem>
                                        {(org.departments || []).map(d => (
                                          <SelectItem key={d.id} value={d.name} className="text-[11px] font-medium">{d.name}</SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (confirm(t('c.settings.OrgSettingsTab.85', { roleName: role.roleName }))) {
                                          updateAndSaveOrg(p => ({ ...p, customDutyRoles: (p.customDutyRoles || []).filter(r => r.id !== role.id) }), t('c.settings.OrgSettingsTab.86', { roleName: role.roleName }));
                                        }
                                      }}
                                      className="text-slate-400 hover:text-rose-600 text-xs font-bold p-0.5 ml-0.5"
                                      title={t('c.settings.OrgSettingsTab.87')}
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>

                                <div className="p-2 border rounded-lg bg-white/95 space-y-1.5 min-h-[54px] shadow-2xs">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.76')}</span>
                                    <span className={cn("font-bold", role.deptName ? "text-indigo-700" : "text-slate-400")}>
                                      {role.deptName || t('c.settings.OrgSettingsTab.43')}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                                    <span className="text-slate-500 font-medium">{t('c.settings.OrgSettingsTab.78')}</span>
                                    <span className="text-indigo-600 font-bold text-[10px]">
                                      {t('c.settings.OrgSettingsTab.79', { featureCount, docCount })}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 pt-1">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openPermissionModal(role.id, role.roleName, rolePerms)}
                                  className="h-7 text-xs font-bold flex-1 bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 mr-1 text-indigo-600" />
                                  {t('c.settings.OrgSettingsTab.80')}
                                </Button>
                                {(() => {
                                  const customHref = role.roleName.includes('안전')
                                    ? '/teacher/safety'
                                    : role.roleName.includes('체육')
                                      ? '/teacher/pe'
                                      : role.roleName.includes('보건')
                                        ? '/teacher/health'
                                        : role.roleName.includes('방과후')
                                          ? '/teacher/afterschool'
                                          : role.roleName.includes('버스')
                                            ? '/teacher/bus'
                                            : role.roleName.includes('인수인계')
                                              ? '/teacher/handover'
                                              : (role.roleName.includes('신입생') || role.roleName.includes('입학') || role.roleName.includes('인터뷰'))
                                                ? '/teacher/admissions'
                                                : role.roleName.includes('장학')
                                                  ? '/teacher/scholarship'
                                                  : !isBuiltInOrExcludedDutyName(role.roleName)
                                                    ? getCustomDutyHref(role.roleName)
                                                    : null;
                                  if (!customHref) return null;
                                  return (
                                    <Link
                                      href={customHref}
                                      className="h-7 px-2 text-[10px] sm:text-[11px] font-bold inline-flex items-center justify-center rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0 transition-colors"
                                      title={t('c.settings.OrgSettingsTab.82')}
                                    >
                                      <ExternalLink className="w-3 h-3 mr-0.5 sm:mr-1 text-indigo-600" />
                                      {t('c.settings.OrgSettingsTab.81')}
                                    </Link>
                                  );
                                })()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
          )}

        {/* ========================================================================= */}
        {/* 2. 하위 탭: 학년별 담임 및 교과                                            */}
        {/* ========================================================================= */}
        {orgSubTab === 'grades' && (
          <div className="space-y-5">
            {/* 상단 통합 제어 바: 학년 조회 (좌측) + 담임/교과 추가/배정 (우측) */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-indigo-50/60 p-3 rounded-xl border border-indigo-100">
              {/* 1. 학년 조회 (좌측) */}
              <div className="flex items-center gap-2 shrink-0">
                <GraduationCap className="w-4 h-4 text-indigo-700 shrink-0" />
                <Label className="text-xs font-bold text-indigo-950 whitespace-nowrap">{t('c.settings.OrgSettingsTab.88')}</Label>
                <Select value={selectedGradeView} onValueChange={setSelectedGradeView}>
                  <SelectTrigger className="w-28 sm:w-32 h-8 text-xs font-bold bg-white border-indigo-200">
                    <SelectValue placeholder={t('p.field_trip_registry.8')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-xs font-bold">{t('p.field_trip_registry.9')}</SelectItem>
                    <SelectItem value="유치원" className="text-xs font-medium">{t('c.settings.OrgSettingsTab.89')}</SelectItem>
                    {[1, 2, 3, 4, 5, 6].map(g => (
                      <SelectItem key={g} value={String(g)} className="text-xs font-medium">{t('p.field_trip_registry.10', { g })}</SelectItem>
                    ))}
                    <SelectItem value="중등" className="text-xs font-medium">{t('c.health.disease_surveillance.DiseaseTable.10')}</SelectItem>
                  </SelectContent>
                </Select>
                <Badge variant="outline" className="text-[11px] font-bold text-indigo-700 bg-white border-indigo-200 shrink-0">
                  {selectedGradeView === 'all' ? t('teacher_page.all_buses') : `${selectedGradeView}${selectedGradeView.endsWith('학년') || selectedGradeView === '유치원' || selectedGradeView === '중등' ? '' : '학년'}`} {' '}{t('c.settings.OrgSettingsTab.90')}
                </Badge>
              </div>

              {/* 구분선 (데스크탑 이상) */}
              <div className="hidden xl:block h-6 w-px bg-indigo-200/80" />

              {/* 2. 추가 / 배정 기능 (우측) */}
              <div className="flex flex-wrap items-center gap-2">
                {/* 학년 선택 */}
                <div className="flex items-center gap-1">
                  <Select value={newHomeroom.grade} onValueChange={val => setNewHomeroom({ ...newHomeroom, grade: val })}>
                    <SelectTrigger className="w-20 h-8 bg-white text-xs font-medium"><SelectValue placeholder={t('student.grade')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="유치원" className="text-xs">{t('c.settings.OrgSettingsTab.89')}</SelectItem>
                      {[1, 2, 3, 4, 5, 6].map(g => (
                        <SelectItem key={g} value={String(g)} className="text-xs">{t('p.field_trip_registry.10', { g })}</SelectItem>
                      ))}
                      <SelectItem value="중등" className="text-xs">{t('c.health.disease_surveillance.DiseaseTable.10')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* 구분: 담임 / 교과 토글 */}
                <div className="flex bg-slate-200/80 p-0.5 rounded-lg border border-slate-300/60 h-8 items-center">
                  <button
                    type="button"
                    onClick={() => setNewHomeroom(prev => ({ ...prev, roleType: 'homeroom' }))}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      newHomeroom.roleType !== 'subject'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('ui.role.담임')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewHomeroom(prev => ({ ...prev, roleType: 'subject' }))}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                      newHomeroom.roleType === 'subject'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t('ui.subject')}
                  </button>
                </div>

                {/* 담임일 때만 반 입력 및 학년부장 스위치 */}
                {newHomeroom.roleType !== 'subject' ? (
                  <>
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      placeholder={t('student.class')}
                      value={newHomeroom.class}
                      onChange={e => setNewHomeroom({ ...newHomeroom, class: e.target.value })}
                      className="w-14 h-8 bg-white text-center font-bold text-xs"
                    />
                    <Label className="text-xs flex items-center gap-1 cursor-pointer select-none px-1">
                      <Switch
                        className="scale-75 origin-left"
                        checked={newHomeroom.isGradeHead}
                        onCheckedChange={(checked) => setNewHomeroom({ ...newHomeroom, isGradeHead: checked })}
                      />
                      <span className="text-[11px] font-semibold text-slate-700">{t('ui.role.부장')}</span>
                    </Label>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-sky-700 bg-sky-100/70 border border-sky-200 px-2 py-1 rounded-md">
                    {newHomeroom.grade}학년 교과
                  </span>
                )}

                {/* 담당 교사 검색 콤보박스 */}
                <div className="w-32 sm:w-36 shrink-0">
                  <SearchableUserSelect
                    users={facultyUsers}
                    value={newHomeroom.email}
                    onSelect={(email) => setNewHomeroom(prev => ({ ...prev, email }))}
                    placeholder={t('c.academic_calendar_sync_modal.26')}
                    triggerClassName="w-32 sm:w-36 h-8 text-xs px-2 font-normal border-slate-300 hover:bg-slate-50 shadow-2xs"
                    panelWidthClass="w-56"
                  />
                </div>

                {/* 추가 / 배정 버튼 */}
                <Button onClick={() => {
                  if (!newHomeroom.email) return toast({ variant: 'destructive', description: t('c.settings.OrgSettingsTab.92')});
                  const grade = newHomeroom.grade;
                  if (newHomeroom.roleType === 'subject') {
                    updateAndSaveOrg(prev => {
                      const prevList = prev.gradeSubjects?.[grade] || [];
                      const updatedList = Array.from(new Set([...prevList, newHomeroom.email]));
                      const newGradeSubjects = { ...(prev.gradeSubjects || {}), [grade]: updatedList };
                      return { ...prev, gradeSubjects: newGradeSubjects };
                    }, t('c.settings.OrgSettingsTab.93', { grade }));
                    setNewHomeroom(prev => ({ ...prev, email: '', isGradeHead: false }));
                  } else {
                    const clazz = (newHomeroom.class || '1').trim();
                    if (!clazz) return toast({ variant: 'destructive', description: t('c.settings.OrgSettingsTab.94') });
                    const key = `${grade}-${clazz}`;
                    updateAndSaveOrg(prev => {
                      const newHomerooms = { ...prev.homerooms, [key]: newHomeroom.email };
                      const newGradeHeads = { ...prev.gradeHeads };
                      if (newHomeroom.isGradeHead) {
                        newGradeHeads[grade] = newHomeroom.email;
                      }
                      return { ...prev, homerooms: newHomerooms, gradeHeads: newGradeHeads };
                    }, t('c.settings.OrgSettingsTab.95', { grade, clazz }));
                    setNewHomeroom(prev => ({ ...prev, email: '', isGradeHead: false }));
                  }
                }} className="h-8 px-3 font-bold bg-indigo-600 hover:bg-indigo-700 text-white text-xs shrink-0">
                  {t('c.settings.OrgSettingsTab.91')}
                </Button>
              </div>
            </div>

            {/* 교과전담교사 등록 및 담당 지정 (자잘한 설명 없이 한 줄 컴팩트 바) */}
            <div className="bg-purple-50/50 border border-purple-200/80 rounded-xl p-2.5 sm:p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 shrink-0">
                  <UserCheck className="w-4 h-4 text-purple-600" />
                  <span className="font-bold text-xs text-purple-950">{t('c.settings.OrgSettingsTab.96')}</span>
                  <Badge variant="outline" className="text-[10px] font-bold text-purple-700 bg-purple-100/80 border-purple-300">
                    {t('c.settings.OrgSettingsTab.97', { length: (org.subjectTeacherGroups || []).length })}
                  </Badge>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Input
                    placeholder={t('c.settings.OrgSettingsTab.98')}
                    value={newSubjectCategoryName}
                    onChange={e => setNewSubjectCategoryName(e.target.value)}
                    className="w-48 sm:w-56 h-8 text-xs bg-white border-purple-200"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (!newSubjectCategoryName.trim()) {
                        toast({ variant: 'destructive', title: t('c.settings.OrgSettingsTab.100'), description: t('c.settings.OrgSettingsTab.101') });
                        return;
                      }
                      const newGrp = {
                        id: Date.now().toString(),
                        categoryName: newSubjectCategoryName.trim(),
                        teacherEmails: []
                      };
                      setOrg(p => ({ ...p, subjectTeacherGroups: [...(p.subjectTeacherGroups || []), newGrp] }));
                      setNewSubjectCategoryName('');
                      toast({ title: t('c.settings.OrgSettingsTab.102'), description: t('c.settings.OrgSettingsTab.103', { categoryName: newGrp.categoryName }) });
                    }}
                    className="h-8 px-3 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shrink-0"
                  >
                    <PlusCircle className="w-3.5 h-3.5 mr-1" />
                    {t('c.settings.OrgSettingsTab.99')}
                  </Button>
                </div>
              </div>

              {/* 등록된 교과전담 과목 및 담당 교사 인라인 태그 목록 */}
              {(org.subjectTeacherGroups || []).length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1.5 border-t border-purple-200/50">
                  {(org.subjectTeacherGroups || []).map(group => (
                    <div key={group.id} className="flex items-center gap-1.5 bg-white border border-purple-200 rounded-lg px-2.5 py-1 shadow-2xs">
                      <span className="font-bold text-xs text-purple-900 shrink-0">{group.categoryName}</span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {group.teacherEmails.length === 0 ? (
                          <span className="text-[10px] text-slate-400">{t('c.settings.OrgSettingsTab.104')}</span>
                        ) : (
                          group.teacherEmails.map(email => {
                            const u = users.find(x => x.email === email);
                            return (
                              <span key={email} className="inline-flex items-center gap-0.5 bg-purple-100 text-purple-800 text-[10px] font-semibold px-1.5 py-0.5 rounded">
                                {u ? u.name : email}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOrg(p => ({
                                      ...p,
                                      subjectTeacherGroups: (p.subjectTeacherGroups || []).map(g =>
                                        g.id === group.id
                                          ? { ...g, teacherEmails: g.teacherEmails.filter(x => x !== email) }
                                          : g
                                      )
                                    }));
                                  }}
                                  className="text-purple-600 hover:text-purple-900 font-bold ml-0.5"
                                >
                                  ×
                                </button>
                              </span>
                            );
                          })
                        )}
                      </div>

                      <div className="w-24 shrink-0">
                        <SearchableUserSelect
                          users={facultyUsers}
                          placeholder={t('c.settings.OrgSettingsTab.105')}
                          clearOnSelect={true}
                          triggerClassName="h-6 w-24 text-[10px] bg-slate-50 border-purple-200"
                          panelWidthClass="w-56"
                          align="end"
                          onSelect={(val) => {
                            if (val && !group.teacherEmails.includes(val)) {
                              setOrg(p => ({
                                ...p,
                                subjectTeacherGroups: (p.subjectTeacherGroups || []).map(g =>
                                  g.id === group.id
                                    ? { ...g, teacherEmails: [...g.teacherEmails, val] }
                                    : g
                                )
                              }));
                            }
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setOrg(p => ({
                            ...p,
                            subjectTeacherGroups: (p.subjectTeacherGroups || []).filter(g => g.id !== group.id)
                          }));
                        }}
                        className="text-slate-400 hover:text-rose-600 text-[11px] font-bold ml-1"
                        title={t('c.settings.OrgSettingsTab.106')}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-purple-700/60 pt-0.5">
                  {t('c.settings.OrgSettingsTab.107')}
                </div>
              )}
            </div>

            {/* 배정된 담임 및 교과 교사 카드 그리드 (선택된 학년 필터링 - 가로폭 축소 및 다열 배치) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2">
              {(() => {
                const matchGrade = (itemGrade: string, viewGrade: string) => {
                  if (viewGrade === 'all') return true;
                  const n1 = String(itemGrade).replace(/\D/g, '');
                  const n2 = String(viewGrade).replace(/\D/g, '');
                  if (n1 && n2) return n1 === n2;
                  return String(itemGrade).trim() === String(viewGrade).trim();
                };

                // 1. Homeroom items
                const homeroomItems = Object.entries(org.homerooms || {}).map(([gradeClass, email]) => {
                  const [grade, clazz] = gradeClass.split('-');
                  return {
                    type: 'homeroom' as const,
                    grade: parseInt(grade, 10) || 0,
                    gradeStr: grade,
                    classNum: parseInt(clazz, 10) || 999,
                    classStr: clazz,
                    email,
                    key: `hr-${gradeClass}`
                  };
                });

                // 2. Grade Subject items
                const subjectItems: any[] = [];
                Object.entries(org.gradeSubjects || {}).forEach(([grade, emails]) => {
                  (emails || []).forEach((email, idx) => {
                    subjectItems.push({
                      type: 'subject' as const,
                      grade: parseInt(grade, 10) || 0,
                      gradeStr: grade,
                      classNum: 1000 + idx,
                      classStr: '교과',
                      email,
                      key: `subj-${grade}-${email}`
                    });
                  });
                });

                // 3. Combined & Filtered by selectedGradeView
                const filteredItems = [...homeroomItems, ...subjectItems].filter(item => {
                  return matchGrade(item.gradeStr, selectedGradeView);
                }).sort((a, b) => {
                  if (a.grade !== b.grade) return a.grade - b.grade;
                  return a.classNum - b.classNum;
                });

                if (filteredItems.length === 0) {
                  return (
                    <div className="col-span-full py-8 text-center text-xs text-muted-foreground bg-slate-50 rounded-xl border border-dashed border-slate-300">
                      {selectedGradeView === 'all'
                        ? t('c.settings.OrgSettingsTab.108')
                        : t('c.settings.OrgSettingsTab.109', { selectedGradeView })}
                    </div>
                  );
                }

                return filteredItems.map((item) => {
                  const user = users.find(u => u.email?.toLowerCase().trim() === item.email?.toLowerCase().trim());
                  const cleanGradeNum = item.gradeStr.replace(/\D/g, '') || item.gradeStr;
                  const isGradeHead = (org.gradeHeads[item.gradeStr] === item.email) || (org.gradeHeads[cleanGradeNum] === item.email) || (org.gradeHeads[`${cleanGradeNum}학년`] === item.email);

                  if (item.type === 'subject') {
                    return (
                      <div key={item.key} className="flex flex-col bg-sky-50/50 border border-sky-200/80 p-2 sm:p-2.5 rounded-xl shadow-2xs space-y-2 justify-between">
                        <div className="flex justify-between items-start gap-1">
                          <div className="flex flex-col overflow-hidden min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-xs text-sky-950 truncate">{t('c.settings.OrgSettingsTab.110', { gradeStr: item.gradeStr })}</span>
                              <Badge variant="outline" className="text-[9px] px-1 py-0 bg-sky-100 text-sky-700 border-sky-300 font-bold shrink-0">{t('ui.subject')}</Badge>
                            </div>
                            <span className="text-xs text-slate-700 font-medium truncate mt-0.5">{user ? user.name : item.email}</span>
                          </div>
                          <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive shrink-0 hover:bg-red-50 hover:text-red-600 rounded p-0" onClick={() => {
                            updateAndSaveOrg(prev => {
                              const prevList = prev.gradeSubjects?.[item.gradeStr] || [];
                              const updatedList = prevList.filter(e => e.toLowerCase() !== item.email.toLowerCase());
                              const newGradeSubjects = { ...(prev.gradeSubjects || {}), [item.gradeStr]: updatedList };
                              return { ...prev, gradeSubjects: newGradeSubjects };
                            }, t('c.settings.OrgSettingsTab.111', { gradeStr: item.gradeStr }));
                          }}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                        <div className="flex items-center justify-between border-t border-sky-200/50 pt-1.5 mt-0.5">
                          <span className="text-[10px] text-sky-700 font-medium truncate">{t('c.settings.OrgSettingsTab.112', { gradeStr: item.gradeStr })}</span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={item.key} className="flex flex-col bg-white border border-slate-200 p-2 sm:p-2.5 rounded-xl shadow-2xs space-y-2 justify-between hover:border-indigo-200 transition-colors">
                      <div className="flex justify-between items-start gap-1">
                        <div className="flex flex-col overflow-hidden min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-bold text-xs text-slate-900 truncate">{t('c.settings.OrgSettingsTab.113', { gradeStr: item.gradeStr, classStr: item.classStr })}</span>
                            {isGradeHead && (
                              <Badge className="text-[9px] px-1 py-0 bg-indigo-600 text-white font-bold shrink-0">{t('ui.role.부장')}</Badge>
                            )}
                          </div>
                          <span className="text-xs text-slate-700 font-medium truncate mt-0.5">{user ? user.name : item.email}</span>
                        </div>
                        <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive shrink-0 hover:bg-red-50 hover:text-red-600 rounded p-0" onClick={() => {
                          updateAndSaveOrg(prev => {
                            const newHomerooms = { ...prev.homerooms };
                            delete newHomerooms[`${item.gradeStr}-${item.classStr}`];
                            const newGradeHeads = { ...prev.gradeHeads };
                            if (newGradeHeads[item.gradeStr] === item.email) {
                              delete newGradeHeads[item.gradeStr];
                            }
                            return { ...prev, homerooms: newHomerooms, gradeHeads: newGradeHeads };
                          }, t('c.settings.OrgSettingsTab.114', { gradeStr: item.gradeStr, classStr: item.classStr }));
                        }}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 mt-0.5">
                        <Label className="text-[11px] flex items-center gap-1 cursor-pointer select-none">
                          <Switch
                            className="scale-75 origin-left"
                            checked={isGradeHead}
                            onCheckedChange={(checked) => {
                              updateAndSaveOrg(prev => {
                                const newGradeHeads = { ...prev.gradeHeads };
                                if (checked) {
                                  newGradeHeads[item.gradeStr] = item.email;
                                } else if (newGradeHeads[item.gradeStr] === item.email) {
                                  delete newGradeHeads[item.gradeStr];
                                }
                                return { ...prev, gradeHeads: newGradeHeads };
                              }, t('c.settings.OrgSettingsTab.115', { gradeStr: item.gradeStr }));
                            }}
                          />
                          <span className={`text-[10px] font-bold transition-colors ${isGradeHead ? 'text-indigo-600' : 'text-muted-foreground'}`}>{t('ui.role.부장')}</span>
                        </Label>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* 담임 및 교과 배정 일괄 등록 카드 */}
            <Card className="border shadow-2xs bg-slate-50/50 mt-4 rounded-xl">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileUp className="w-3.5 h-3.5 text-indigo-600" />
                  {t('c.settings.OrgSettingsTab.116')}
                </CardTitle>
                <CardDescription className="text-[11px]">
                  {t('c.settings.OrgSettingsTab.117')}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 flex flex-col sm:flex-row items-center gap-2">
                <Input type="file" accept=".xlsx, .xls" onChange={handleHomeroomFileSelect} className="h-8 flex-grow text-xs bg-white rounded-lg"/>
                <div className="flex gap-1.5 w-full sm:w-auto shrink-0">
                  <Button onClick={handleDownloadHomeroomTemplate} variant="outline" size="sm" className="h-8 text-xs font-semibold rounded-lg">
                    <Download className="mr-1.5 h-3.5 w-3.5"/>
                    {t('c.settings.OrgSettingsTab.118')}
                  </Button>
                  <Button onClick={handleHomeroomUpload} disabled={isUploading || !selectedHomeroomFile} size="sm" className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
                    {isUploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/> : <FileUp className="mr-1.5 h-3.5 w-3.5"/>}
                    {t('c.settings_modal.396')}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* 동명이인 발생 시 선택 UI */}
            {duplicatePendingRows.length > 0 && (
              <div className="space-y-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-amber-800 text-xs">{t('c.settings.OrgSettingsTab.119')}</h5>
                  <span className="text-xs text-amber-600 font-bold">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: duplicatePendingRows.length })}</span>
                </div>
                <p className="text-[11px] text-amber-700">{t('c.settings.OrgSettingsTab.120')}</p>
                <div className="space-y-2">
                  {duplicatePendingRows.map(row => {
                    const key = `${row.grade}-${row.class}`;
                    return (
                      <div key={key} className="flex items-center gap-3 bg-white rounded-lg border border-amber-200 px-3 py-2">
                        <span className="text-xs font-bold text-gray-900 shrink-0 w-20">{t('p.parents.bus.student.student_page_content.4', { grade: row.grade, class: row.class })}</span>
                        <Select
                          value={duplicateResolvedEmails[key] || ''}
                          onValueChange={(val) => setDuplicateResolvedEmails(prev => ({ ...prev, [key]: val }))}
                        >
                          <SelectTrigger className="h-8 flex-1 text-xs">
                            <SelectValue placeholder={t('c.settings.OrgSettingsTab.121')} />
                          </SelectTrigger>
                          <SelectContent>
                            {row.candidates.map(c => (
                              <SelectItem key={c.email} value={c.email} className="text-xs">
                                {c.name} ({c.email}) — {c.role}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {row.isHead && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded shrink-0">{t('ui.role.학년부장')}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2 justify-end pt-1">
                  <Button variant="outline" size="sm" onClick={() => { setDuplicatePendingRows([]); setDuplicateResolvedEmails({}); }} className="h-7 text-xs">
                    {t('cancel')}
                  </Button>
                  <Button size="sm" onClick={handleResolveDuplicates} className="h-7 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white">
                    {t('c.settings.OrgSettingsTab.122', { length: Object.keys(duplicateResolvedEmails).length, length2: duplicatePendingRows.length })}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. 하위 탭: 부서 관리 (부서 선택 탭 + 집중형 와이드 관리 카드)               */}
        {/* ========================================================================= */}
        {orgSubTab === 'departments' && (
          <div className="space-y-2.5">
            {/* 상단 제어 바: 부서 드롭다운 선택 + 새 부서 추가 폼 */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-indigo-50/60 p-2 px-3 rounded-xl border border-indigo-100 shadow-2xs">
              {/* 좌측: 부서 선택 드롭다운 */}
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <FolderKanban className="w-4 h-4 text-indigo-700 shrink-0" />
                <Label className="text-xs font-bold text-indigo-950 whitespace-nowrap shrink-0">{t('c.settings.OrgSettingsTab.123')}</Label>

                {(org.departments || []).length === 0 ? (
                  <span className="text-xs text-slate-400 font-medium">{t('c.settings.OrgSettingsTab.124')}</span>
                ) : (
                  <Select
                    value={activeDept?.id || ''}
                    onValueChange={(val) => setSelectedDeptId(val)}
                  >
                    <SelectTrigger className="w-48 sm:w-56 h-8 text-xs font-bold bg-white border-indigo-200 text-slate-900 shadow-2xs">
                      <SelectValue placeholder={t('c.document_form.PresetManagementDialog.8')} />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {(org.departments || []).map(dept => (
                        <SelectItem key={dept.id} value={dept.id} className="text-xs font-semibold">
                          <div className="flex items-center justify-between gap-3 w-full">
                            <span>{dept.name}</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {t('c.settings.OrgSettingsTab.125', { length: dept.memberEmails.length })}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {activeDept && (
                  <Badge variant="outline" className="hidden sm:inline-flex text-[10px] font-bold bg-white text-indigo-700 border-indigo-200 px-2 py-0.5 shadow-2xs shrink-0">
                    {t('c.settings.OrgSettingsTab.126', { length: (org.departments || []).length })}
                  </Badge>
                )}

                {/* 귀임 교원 지정 체크박스 */}
                {activeDept && (
                  <div className="flex items-center gap-1.5 ml-1.5 sm:ml-2 border-l border-indigo-200/80 pl-2 shrink-0">
                    <input
                      type="checkbox"
                      id="returning-mode-check"
                      checked={returningMode}
                      onChange={(e) => setReturningMode(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <label
                      htmlFor="returning-mode-check"
                      title={t('c.settings.OrgSettingsTab.127')}
                      className="text-xs font-bold text-indigo-950 cursor-pointer flex items-center gap-1 select-none"
                    >
                      <span>{t('c.settings.OrgSettingsTab.128')}</span>
                      {returningMode && (
                        <span className="text-[9px] text-amber-800 bg-amber-100 font-black px-1 py-0.2 rounded border border-amber-300 animate-pulse">
                          ON
                        </span>
                      )}
                    </label>
                  </div>
                )}
              </div>

              {/* 우측: 새 부서 추가 인라인 폼 */}
              <div className="flex items-center gap-1.5 shrink-0 pt-1 sm:pt-0 sm:border-l sm:border-indigo-100 sm:pl-3">
                <Input
                  placeholder={t('c.settings.OrgSettingsTab.129')}
                  value={newDeptName}
                  onChange={e => setNewDeptName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addDepartment()}
                  className="h-8 text-xs w-full sm:w-40 bg-white border-indigo-200"
                />
                <Button onClick={addDepartment} size="sm" className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 px-2.5 shadow-2xs">
                  <PlusCircle className="w-3.5 h-3.5 mr-1" />
                  {t('c.settings.OrgSettingsTab.130')}
                </Button>
              </div>
            </div>

            {/* 상단 제어 바 2: Google Drive 부서별 / 전체 부서 동기화 바 */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 bg-slate-50/90 p-2 px-3 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-800">{t('c.settings.OrgSettingsTab.131')}</span>
                </div>

                {academicYearOptions && academicYearOptions.length > 0 && setSelectedAcademicYear && (
                  <select
                    value={activeSyncYear}
                    onChange={(e) => setSelectedAcademicYear(e.target.value)}
                    className="h-7 text-[11px] font-bold border border-indigo-200 rounded-lg px-2 bg-white text-indigo-900 focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer"
                    aria-label={t('c.settings.OrgSettingsTab.132')}
                  >
                    {academicYearOptions.map(yr => (
                      <option key={yr} value={yr}>{t('c.settings_modal.287', { yr })}</option>
                    ))}
                  </select>
                )}

                {!googleDriveConfig?.rootFolderId ? (
                  <Badge variant="outline" className="text-[10px] font-bold bg-amber-50 text-amber-800 border-amber-300 px-2 py-0.5">
                    {t('c.settings.OrgSettingsTab.133')}
                  </Badge>
                ) : (
                  <>
                    <Badge variant="outline" className="text-[10px] font-bold bg-white text-indigo-700 border-indigo-200 px-2 py-0.5">
                      {t('c.settings.OrgSettingsTab.134', { length: Object.keys(currentYearDriveFolders?.departmentFolders || {}).length, length2: plannedDeptFolders.length })}
                    </Badge>
                    {currentYearDriveFolders?.yearFolderUrl && (
                      <a
                        href={currentYearDriveFolders.yearFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10.5px] font-bold text-indigo-600 hover:text-indigo-800 bg-white border border-indigo-200 rounded-md px-2 py-0.5"
                      >
                        <Folder className="w-3 h-3" />
                        <span>{t('c.settings.OrgSettingsTab.135', { activeSyncYear })}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <Select
                  value={
                    driveSyncScope === '__ALL__' || plannedDeptFolders.some(p => p.deptName === driveSyncScope)
                      ? driveSyncScope
                      : '__ALL__'
                  }
                  onValueChange={setDriveSyncScope}
                >
                  <SelectTrigger className="h-8 w-48 sm:w-56 text-xs font-semibold bg-white border-slate-200 text-slate-800 shadow-2xs">
                    <SelectValue placeholder={t('c.settings.OrgSettingsTab.136')} />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="__ALL__" className="text-xs font-bold text-indigo-700">
                      {t('c.settings.OrgSettingsTab.137', { length: plannedDeptFolders.length })}
                    </SelectItem>
                    {plannedDeptFolders.length > 0 && <SelectSeparator />}
                    {plannedDeptFolders.map((plan) => (
                      <SelectItem key={plan.deptName} value={plan.deptName} className="text-xs font-medium">
                        {t('c.settings.OrgSettingsTab.138', { deptName: plan.deptName, length: plan.tasks.length })}{activeDept?.name === plan.deptName ? t('c.settings.OrgSettingsTab.139') : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  size="sm"
                  disabled={isSyncingFolders || !onSyncDepartmentFolders}
                  onClick={() => {
                    const validScope =
                      driveSyncScope === '__ALL__' || !plannedDeptFolders.some(p => p.deptName === driveSyncScope)
                        ? undefined
                        : [driveSyncScope];
                    onSyncDepartmentFolders?.(validScope, activeSyncYear);
                  }}
                  className="h-8 px-3 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs shrink-0 gap-1.5"
                >
                  {isSyncingFolders ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{t('c.settings.OrgSettingsTab.140')}</span>
                </Button>
              </div>
            </div>

            {/* 선택된 부서 단일 와이드 관리 카드 */}
            {(() => {
              if (!activeDept) {
                return (
                  <div className="p-6 text-center bg-slate-50 border border-dashed rounded-xl space-y-1">
                    <FolderKanban className="w-6 h-6 mx-auto text-slate-300" />
                    <p className="text-xs font-bold text-slate-600">{t('c.settings.OrgSettingsTab.141')}</p>
                    <p className="text-[11px] text-slate-400">{t('c.settings.OrgSettingsTab.142')}</p>
                  </div>
                );
              }

              const dept = activeDept;

              // 교원의 담당 업무 목록을 계산하는 헬퍼 함수
              const getStaffDutyRoles = (email: string): string[] => {
                if (!email) return [];
                const emailLower = email.toLowerCase();
                const matchedDuties: string[] = [];

                if (org.peTeachers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('학교체육');
                if (org.afterschoolManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('방과후학교');
                if (org.busManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('스쿨버스');
                if (org.systemManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('시스템설정');
                if (org.healthTeachers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('보건교사');
                if (org.safetyManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('안전지도');
                if (org.specialTeachers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('특수교사');
                if (org.librarianTeachers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('사서교사');
                if (org.handoverManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('인수인계');
                if (org.graduationManagers?.some(m => m.toLowerCase() === emailLower)) matchedDuties.push('졸업');
                if (org.volunteerManager && org.volunteerManager.toLowerCase() === emailLower) matchedDuties.push('봉사활동');

                (org.customDutyRoles || []).forEach(duty => {
                  if (duty.teacherEmails?.some(m => m.toLowerCase() === emailLower)) {
                    matchedDuties.push(duty.roleName);
                  }
                });

                return matchedDuties;
              };

              // 1. 학교 전체의 업무 직책 목록 (기본 7종 + 커스텀 직책)
              const allSystemDuties: { id: string; name: string; deptName?: string }[] = [
                { id: 'pe', name: '학교체육', deptName: org.dutyRoleDepts?.['pe'] },
                { id: 'health', name: '보건교사', deptName: org.dutyRoleDepts?.['health'] },
                { id: 'safety', name: '안전지도', deptName: org.dutyRoleDepts?.['safety'] },
                { id: 'afterschool', name: '방과후학교', deptName: org.dutyRoleDepts?.['afterschool'] },
                { id: 'bus', name: '스쿨버스', deptName: org.dutyRoleDepts?.['bus'] },
                { id: 'system', name: '시스템설정', deptName: org.dutyRoleDepts?.['system'] },
                { id: 'special', name: '특수교사', deptName: org.dutyRoleDepts?.['special'] },
                { id: 'librarian', name: '사서교사', deptName: org.dutyRoleDepts?.['librarian'] },
                { id: 'handover', name: '인수인계', deptName: org.dutyRoleDepts?.['handover'] },
                { id: 'graduation', name: '졸업', deptName: org.dutyRoleDepts?.['graduation'] },
                { id: 'volunteer', name: '봉사활동', deptName: org.dutyRoleDepts?.['volunteer'] },
                ...(org.customDutyRoles || []).map(duty => ({
                  id: duty.id,
                  name: duty.roleName,
                  deptName: duty.deptName
                }))
              ];

              // 2. 해당 부서 소관으로 연결된 업무 직책 목록
              const deptDuties = allSystemDuties.filter(d => d.deptName === dept.name);
              const otherDuties = allSystemDuties.filter(d => d.deptName !== dept.name);

              const headDutyList = dept.headEmail ? getStaffDutyRoles(dept.headEmail) : [];

              return (
                <Card className="border border-slate-200 shadow-2xs rounded-xl bg-white">
                  {/* 컴팩트 단일 헤더 바: 부서명 + 소관업무 요약 + 소관업무 배속 드롭다운 + 삭제 버튼 */}
                  <div className="px-3 py-1.5 bg-slate-50 border-b rounded-t-xl flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <FolderKanban className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="text-xs font-bold text-slate-900">{dept.name}</span>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-white text-indigo-700 border-indigo-200 font-bold">
                        {t('c.settings.OrgSettingsTab.145', { length: dept.memberEmails.length })}
                      </Badge>

                      {/* 소관 업무 배지 목록 */}
                      {deptDuties.length > 0 ? (
                        <div className="flex items-center gap-1 ml-1 flex-wrap">
                          <span className="text-[10px] text-slate-400 font-semibold">{t('c.settings.OrgSettingsTab.146')}</span>
                          {deptDuties.map(duty => (
                            <Badge key={duty.id} variant="outline" className="text-[9px] font-bold bg-indigo-50 text-indigo-700 border-indigo-200 px-1.5 py-0">
                              {duty.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium ml-1">{t('c.settings.OrgSettingsTab.147')}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* 부서 소관 업무 추가/가져오기 드롭다운 */}
                      <Select onValueChange={(val) => {
                        if (val === '__CREATE_DEPT_DUTY__') {
                          const customName = window.prompt(t('c.settings.OrgSettingsTab.148'));
                          if (customName?.trim()) {
                            createAndAssignCustomDuty(customName.trim(), dept.name);
                          }
                        } else {
                          if (['afterschool', 'bus', 'system', 'pe', 'health', 'safety', 'special', 'librarian', 'handover', 'graduation', 'volunteer'].includes(val)) {
                            setOrg(prev => ({
                              ...prev,
                              dutyRoleDepts: { ...(prev.dutyRoleDepts || {}), [val]: dept.name }
                            }));
                          } else {
                            setOrg(prev => ({
                              ...prev,
                              customDutyRoles: (prev.customDutyRoles || []).map(r => r.id === val ? { ...r, deptName: dept.name } : r)
                            }));
                          }
                        }
                      }}>
                        <SelectTrigger className="h-6 px-2 text-[10px] bg-white hover:bg-slate-100 border-slate-200 text-slate-700 font-bold">
                          <SelectValue placeholder={t('c.settings.OrgSettingsTab.149')} />
                        </SelectTrigger>
                        <SelectContent>
                          {otherDuties.length > 0 && (
                            <SelectGroup>
                              <SelectLabel className="text-[10px] text-slate-500 font-bold">{t('c.settings.OrgSettingsTab.150')}</SelectLabel>
                              {otherDuties.map(d => (
                                <SelectItem key={d.id} value={d.id} className="text-xs">
                                  {d.name} {d.deptName ? `(${d.deptName})` : t('c.settings.OrgSettingsTab.151')}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          )}
                          <SelectSeparator />
                          <SelectItem value="__CREATE_DEPT_DUTY__" className="text-xs font-bold text-indigo-600">
                            {t('c.settings.OrgSettingsTab.152')}
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded px-1.5"
                        onClick={() => deleteDepartment(dept.id)}
                        title={t('c.settings.OrgSettingsTab.153')}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        {t('delete')}
                      </Button>
                    </div>
                  </div>

                  {/* 부서별 Google Drive 폴더 및 하위 귀속 업무 폴더 현황 스트립 */}
                  {(() => {
                    const deptPlan = plannedDeptFolders.find(p => p.deptName === dept.name);
                    const syncedDept = currentYearDriveFolders?.departmentFolders?.[dept.name];
                    const syncedTaskMap = new Map((syncedDept?.taskFolders || []).map(tf => [tf.name, tf]));
                    const planTasks = deptPlan?.tasks || [];

                    return (
                      <div className="px-3 py-1.5 bg-indigo-50/30 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className="text-[10.5px] font-bold text-indigo-900 flex items-center gap-1 shrink-0">
                            <Folder className="w-3 h-3 text-indigo-600" />
                            {t('c.settings.OrgSettingsTab.154', { activeSyncYear })}
                          </span>
                          {syncedDept?.folderUrl && (
                            <a
                              href={syncedDept.folderUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-600 text-white hover:bg-indigo-700 shrink-0"
                            >
                              <span>{t('c.settings.OrgSettingsTab.155', { name: dept.name })}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {planTasks.length === 0 ? (
                            <span className="text-[10px] text-slate-400">{t('c.settings.OrgSettingsTab.156')}</span>
                          ) : (
                            planTasks.map((pt) => {
                              const syncedTask = syncedTaskMap.get(pt.folderName);
                              return syncedTask?.url ? (
                                <a
                                  key={pt.folderName}
                                  href={syncedTask.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50 shrink-0"
                                  title={t('c.settings.OrgSettingsTab.157')}
                                >
                                  <span>{pt.folderName}</span>
                                  <ExternalLink className="w-2.5 h-2.5 text-emerald-600" />
                                </a>
                              ) : (
                                <span
                                  key={pt.folderName}
                                  className="inline-flex items-center text-[10px] font-medium px-1.5 py-0.2 rounded bg-white text-slate-500 border border-dashed border-slate-300 shrink-0"
                                  title={t('c.settings.OrgSettingsTab.158')}
                                >
                                  {pt.folderName}
                                </span>
                              );
                            })
                          )}
                        </div>
                        {onSyncDepartmentFolders && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSyncingFolders}
                            onClick={() => onSyncDepartmentFolders([dept.name], activeSyncYear)}
                            className="h-6 px-2 text-[10px] font-bold text-indigo-700 bg-white border-indigo-200 hover:bg-indigo-50 shrink-0 gap-1"
                          >
                            {isSyncingFolders ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <RefreshCw className="w-2.5 h-2.5" />}
                            <span>{t('c.settings.OrgSettingsTab.159', { name: dept.name })}</span>
                          </Button>
                        )}
                      </div>
                    );
                  })()}

                  <CardContent className="p-2.5 space-y-2">
                    {/* 2단 그리드: 좌측 부장 교사 관리 / 우측 소속 부원 관리 (가로 병렬 배치) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {/* 1. 좌측 (1열): 부장 교사 관리 카드 */}
                      <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/50 space-y-2 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Label className="text-xs font-bold text-slate-800 shrink-0 whitespace-nowrap">
                                {t('c.settings.OrgSettingsTab.160')}
                              </Label>
                              {renderReturningCheckbox(dept.headEmail, `head-${dept.id}`)}
                            </div>

                            {/* 부장 교사 업무 배정 드롭다운 (항상 표시) */}
                            {dept.headEmail && (
                              <Select onValueChange={(val) => {
                                if (val === '__CREATE_HEAD_DUTY__') {
                                  const customName = window.prompt(t('c.settings.OrgSettingsTab.161'));
                                  if (customName?.trim()) {
                                    createAndAssignCustomDuty(customName.trim(), dept.name, dept.headEmail!);
                                  }
                                } else {
                                  assignDutyToMember(val, dept.headEmail!);
                                }
                              }}>
                                <SelectTrigger className="h-5 w-28 px-1.5 text-[10px] bg-indigo-50 hover:bg-indigo-100 border-indigo-200 rounded-md text-indigo-700 font-bold shrink-0">
                                  <SelectValue placeholder={t('c.settings.OrgSettingsTab.162')} />
                                </SelectTrigger>
                                <SelectContent className="max-h-60">
                                  {deptDuties.length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] text-indigo-900 font-bold">{t('c.settings.OrgSettingsTab.163')}</SelectLabel>
                                      {deptDuties.filter(d => !headDutyList.includes(d.name)).map(d => (
                                        <SelectItem key={d.id} value={d.id} className="text-xs font-semibold">
                                          {d.name}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}
                                  {otherDuties.filter(d => !headDutyList.includes(d.name)).length > 0 && (
                                    <SelectGroup>
                                      <SelectLabel className="text-[10px] text-slate-500 font-bold">{t('c.settings.OrgSettingsTab.164')}</SelectLabel>
                                      {otherDuties.filter(d => !headDutyList.includes(d.name)).map(d => (
                                        <SelectItem key={d.id} value={d.id} className="text-xs">
                                          {d.name} {d.deptName ? `(${d.deptName})` : ''}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )}
                                  <SelectSeparator />
                                  <SelectItem value="__CREATE_HEAD_DUTY__" className="text-xs font-bold text-indigo-600">
                                    {t('c.settings.OrgSettingsTab.165')}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                          </div>

                          <SearchableUserSelect
                            users={facultyUsers}
                            value={dept.headEmail || ''}
                            onSelect={(val) => updateDeptHead(dept.id, val)}
                            placeholder={t('c.settings.OrgSettingsTab.166')}
                            allowUnassign={true}
                            unassignLabel={t('c.settings.FacilitiesOrgTab.37')}
                            triggerClassName="h-7 text-xs bg-white font-medium border-slate-200 w-full"
                            panelWidthClass="w-64"
                          />

                          {/* 부장 교사의 담당 업무 배지 목록 */}
                          {headDutyList.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {headDutyList.map(duty => (
                                <span key={duty} className="inline-flex items-center gap-1 bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                                  {duty}
                                  <button
                                    type="button"
                                    onClick={() => removeDutyFromMember(duty, dept.headEmail!)}
                                    className="text-indigo-500 hover:text-indigo-800 font-bold ml-0.5"
                                    title={t('c.settings.OrgSettingsTab.167')}
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                        </div>
                      </div>

                      {/* 2. 우측 (2열): 소속 부원 배정 및 소관 업무 지정 카드 */}
                      <div className="md:col-span-2 border border-slate-200 rounded-lg p-2.5 bg-white space-y-2 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-xs font-bold text-slate-800 shrink-0">
                              {t('c.settings.OrgSettingsTab.168', { length: dept.memberEmails.length })}
                            </Label>
                            <div className="w-48 sm:w-56">
                              <SearchableUserSelect
                                users={facultyUsers}
                                placeholder={t('c.settings.OrgSettingsTab.169')}
                                clearOnSelect={true}
                                triggerClassName="h-7 text-xs bg-slate-50 border-slate-200"
                                panelWidthClass="w-56"
                                onSelect={(val) => addDeptMember(dept.id, val)}
                              />
                            </div>
                          </div>

                          {/* 소속 부원 카드 목록 (2열 그리드) */}
                          {dept.memberEmails.length === 0 ? (
                            <div className="p-4 text-center bg-slate-50 rounded-lg border border-dashed text-slate-400 text-xs">
                              {t('c.settings.OrgSettingsTab.170')}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-[340px] overflow-y-auto pr-0.5">
                              {dept.memberEmails.map(email => {
                                const cleanEmail = String(email || '').toLowerCase().trim();
                                const u = users.find(user => user.email?.toLowerCase().trim() === cleanEmail);
                                const staffDuties = getStaffDutyRoles(cleanEmail);

                                return (
                                  <div key={email} className="flex flex-col gap-1 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 p-1.5 px-2 rounded-md transition-colors">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="space-y-0.5 min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-bold text-xs text-slate-900 truncate">{u ? u.name : email}</span>
                                          <span className="text-[10px] text-slate-400 truncate">{u ? u.role : ''}</span>
                                          {renderReturningCheckbox(cleanEmail, `${dept.id}-${cleanEmail}`)}
                                        </div>

                                        {/* 담당 업무 배지 */}
                                        <div className="flex items-center gap-1 flex-wrap">
                                          {staffDuties.length > 0 ? (
                                            staffDuties.map(duty => (
                                              <span key={duty} className="inline-flex items-center gap-1 bg-white text-indigo-700 border border-indigo-200 text-[9px] font-bold px-1.5 py-0 rounded shadow-2xs">
                                                {duty}
                                                <button
                                                  type="button"
                                                  onClick={() => removeDutyFromMember(duty, email)}
                                                  className="text-indigo-500 hover:text-indigo-800 font-bold ml-0.5"
                                                  title={t('c.settings.OrgSettingsTab.167')}
                                                >
                                                  ×
                                                </button>
                                              </span>
                                            ))
                                          ) : (
                                            <span className="text-[10px] text-slate-400 font-normal">{t('ui.header.no_duty')}</span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        {/* 소관 업무 배정 드롭다운 (항상 선명하게 노출) */}
                                        <Select onValueChange={(val) => {
                                          if (val === '__CREATE_MEMBER_DUTY__') {
                                            const customName = window.prompt(`${u ? u.name : email} 교사에게 새로 부여할 담당 업무명을 입력해 주세요 (예: 방과후 강사 관리, 출결 관리):`);
                                            if (customName?.trim()) {
                                              createAndAssignCustomDuty(customName.trim(), dept.name, email);
                                            }
                                          } else {
                                            assignDutyToMember(val, email);
                                          }
                                        }}>
                                          <SelectTrigger className="h-5.5 w-22 px-1 text-[9px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 rounded font-bold">
                                            <SelectValue placeholder={t('c.settings.OrgSettingsTab.162')} />
                                          </SelectTrigger>
                                          <SelectContent className="max-h-60">
                                            {deptDuties.length > 0 && (
                                              <SelectGroup>
                                                <SelectLabel className="text-[10px] text-indigo-900 font-bold">{t('c.settings.OrgSettingsTab.163')}</SelectLabel>
                                                {deptDuties.filter(d => !staffDuties.includes(d.name)).map(d => (
                                                  <SelectItem key={d.id} value={d.id} className="text-xs font-semibold">
                                                    {d.name}
                                                  </SelectItem>
                                                ))}
                                              </SelectGroup>
                                            )}
                                            {otherDuties.filter(d => !staffDuties.includes(d.name)).length > 0 && (
                                              <SelectGroup>
                                                <SelectLabel className="text-[10px] text-slate-500 font-bold">{t('c.settings.OrgSettingsTab.171')}</SelectLabel>
                                                {otherDuties.filter(d => !staffDuties.includes(d.name)).map(d => (
                                                  <SelectItem key={d.id} value={d.id} className="text-xs">
                                                    {d.name} {d.deptName ? `(${d.deptName})` : ''}
                                                  </SelectItem>
                                                ))}
                                              </SelectGroup>
                                            )}
                                            <SelectSeparator />
                                            <SelectItem value="__CREATE_MEMBER_DUTY__" className="text-xs font-bold text-indigo-600">
                                              {t('c.settings.OrgSettingsTab.165')}
                                            </SelectItem>
                                          </SelectContent>
                                        </Select>

                                        <button
                                          onClick={() => removeDeptMember(dept.id, email)}
                                          className="text-slate-400 hover:text-rose-600 font-bold p-0.5 rounded hover:bg-white"
                                          title={t('c.settings.OrgSettingsTab.172')}
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* 부서 일괄 등록 엑셀 카드 */}
            <Card className="border shadow-2xs bg-slate-50/50 rounded-xl">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileUp className="w-3.5 h-3.5 text-indigo-600" />
                  {t('c.settings.OrgSettingsTab.173')}
                </CardTitle>
                <CardDescription className="text-[11px]">
                  {t('c.settings.OrgSettingsTab.174')}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 flex flex-col sm:flex-row items-center gap-2">
                <Input type="file" accept=".xlsx, .xls" onChange={handleDeptFileSelect} className="h-8 flex-grow text-xs bg-white rounded-lg"/>
                <div className="flex gap-1.5 w-full sm:w-auto shrink-0">
                  <Button onClick={handleDownloadDeptTemplate} variant="outline" size="sm" className="h-8 text-xs font-semibold rounded-lg">
                    <Download className="mr-1.5 h-3.5 w-3.5"/>
                    {t('c.settings.OrgSettingsTab.118')}
                  </Button>
                  <Button onClick={handleDeptUpload} disabled={isUploading || !selectedDeptFile} size="sm" className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg">
                    {isUploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/> : <FileUp className="mr-1.5 h-3.5 w-3.5"/>}
                    {t('c.settings_modal.396')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* 5. 하위 탭: 시설 및 학급 */}
        {orgSubTab === 'facilities' && (
          <div className="p-6">
            <FacilitiesOrgTab />
          </div>
        )}
      </div>

      <div className="shrink-0 px-6 py-3.5 border-t flex justify-end bg-slate-50/70">
        <Button onClick={handleOrgSave} disabled={isSaving} className="h-9 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs">
          {isSaving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
          {t('c.settings.OrgSettingsTab.175')}
        </Button>
      </div>

      <HandoverAdminModal
        open={isHandoverAdminModalOpen}
        onOpenChange={setIsHandoverAdminModalOpen}
        currentUserProfile={currentProfile || ({} as any)}
      />

      <CustomFeatureRequestManagerModal
        open={isFeatureRequestsModalOpen}
        onOpenChange={setIsFeatureRequestsModalOpen}
        requests={customFeatureRequests}
        adminEmail={currentProfile?.email || ''}
        adminName={currentProfile?.name || currentProfile?.email || '시스템 담당자'}
      />

    </TabsContent>
  );
}
