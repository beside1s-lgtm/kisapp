'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  User,
  Star,
  BookOpen,
  MessageSquare,
  Sparkles,
  Smile,
  CheckCircle2,
  Clock,
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  RotateCcw,
  Check,
  Send,
  Calendar,
  Upload,
  Image as ImageIcon,
  Camera,
  Loader2,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { DeskSlot } from '@/lib/types/seating';
import { getPraiseTier } from '@/lib/types/seating';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { isFemaleStudent, isMaleStudent } from '@/lib/services/seatingService';
import type { TeamColorTheme } from '@/lib/types/teams';
import {
  AVATAR_PRESETS,
  getCustomAvatar,
  saveCustomAvatar,
  type CustomAvatarData,
} from '@/lib/types/avatars';
import { optimizeStudentPhoto } from '@/lib/utils/imageOptimizer';
import {
  onHomeworksUpdate,
  onHomeworkChecksUpdate,
  setHomeworkCheck,
  onBehaviorsUpdate,
  addBehaviorRecord,
  deleteBehaviorRecord,
} from '@/lib/services/homeroomClassService';
import type {
  HomeroomHomework,
  HomeroomHomeworkCheck,
  HomeroomBehaviorRecord,
} from '@/lib/types/homeroomClass';
import { useTranslation } from '@/hooks/use-translation';

interface StudentDetailModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  targetSlot: DeskSlot | null;
  student: MasterStudent | null;
  classKey: string;
  classLabel?: string;
  isFullscreen?: boolean;
  onPraiseChange?: (slotId: string, delta: number) => void;
  studentTeamInfo?: {
    teamName: string;
    theme: TeamColorTheme;
    isLeader?: boolean;
  };
}

const PRAISE_QUICK_REASONS = [
  '적극적인 발표',
  '바른 경청 태도',
  '친구 배려·협동',
  '모둠 활동 솔선수범',
  '과제·청소 완벽',
  '친절과 배려',
];

export const StudentDetailModal: React.FC<StudentDetailModalProps> = ({
  isOpen,
  onOpenChange,
  targetSlot,
  student,
  classKey,
  classLabel,
  isFullscreen,
  onPraiseChange,
  studentTeamInfo,
}) => {
  const { t } = useTranslation();
  const { toast } = useToast();

  // 뷰 모드: 'CARD' (학생 프로필 카드) | 'MANAGE' (수업·학생 관리 톱니바퀴 모드)
  const [viewMode, setViewMode] = useState<'CARD' | 'MANAGE'>('CARD');
  // 관리 모드 내부 서브 탭: 'AVATAR' | 'HOMEWORK' | 'PRAISE' | 'CONSULT'
  const [manageTab, setManageTab] = useState<'AVATAR' | 'HOMEWORK' | 'PRAISE' | 'CONSULT'>('AVATAR');

  // 커스텀 아바타 상태
  const [customAvatar, setCustomAvatar] = useState<CustomAvatarData | null>(null);

  // 숙제 및 체크 데이터
  const [homeworks, setHomeworks] = useState<HomeroomHomework[]>([]);
  const [hwChecks, setHwChecks] = useState<HomeroomHomeworkCheck[]>([]);

  // 상담 및 관찰 기록 데이터
  const [behaviors, setBehaviors] = useState<HomeroomBehaviorRecord[]>([]);
  const [newConsultContent, setNewConsultContent] = useState('');
  const [newConsultDate, setNewConsultDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [isSubmittingConsult, setIsSubmittingConsult] = useState(false);

  // 사용자 지정 사진 파일 업로드 및 자동 최적화 상태
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // 모달이 열리거나 타깃 학생이 바뀔 때 초기화
  useEffect(() => {
    if (!isOpen || !targetSlot?.studentId) return;

    setViewMode('CARD');
    const saved = getCustomAvatar(classKey, targetSlot.studentId);
    setCustomAvatar(saved);

    // 숙제 목록 구독
    const unsubHw = onHomeworksUpdate(classKey, (list) => {
      setHomeworks(list);
    });

    // 숙제 체크 구독
    const unsubChecks = onHomeworkChecksUpdate(classKey, (checks) => {
      setHwChecks(checks);
    });

    // 상담 및 행동 기록 구독
    const unsubBehaviors = onBehaviorsUpdate(classKey, (records) => {
      // 해당 학생의 기록만 필터링
      const studentRecords = records.filter(
        (r) => r.studentId === targetSlot.studentId
      );
      setBehaviors(studentRecords);
    });

    return () => {
      unsubHw();
      unsubChecks();
      unsubBehaviors();
    };
  }, [isOpen, targetSlot?.studentId, classKey]);

  if (!targetSlot || !targetSlot.studentId) return null;

  const studentId = targetSlot.studentId;
  const studentName = student?.name || targetSlot.studentName || t('c.teacher.homeroom.seating.StudentDetailModal.7');
  const studentNum = student?.studentNum || targetSlot.studentNum || '';

  // 통합학생정보(student.gender)를 최우선 단일진실공급원(SSOT)으로 성별 판정
  const currentGender = student?.gender || targetSlot.studentGender;
  const isFemale = student
    ? isFemaleStudent(student)
    : (currentGender === 'Female' || currentGender === '여' || currentGender === '여자' || currentGender === 'F');
  const isMale = !isFemale;

  const defaultPhotoUrl = student?.photoUrl || targetSlot.studentPhotoUrl;
  const praisePoints = targetSlot.praisePoints || 0;
  const praiseTier = getPraiseTier(praisePoints, classKey);

  // ─── 1. 아바타 선택 및 저장 핸들러 ───
  const handleSelectAvatarPreset = (preset: typeof AVATAR_PRESETS[0]) => {
    const avatarData: CustomAvatarData = {
      type: 'preset',
      value: preset.id,
      emoji: preset.emoji,
      name: preset.name,
      bgClass: preset.bgClass,
      borderClass: preset.borderClass,
      updatedAt: new Date().toISOString(),
    };
    saveCustomAvatar(classKey, studentId, avatarData);
    setCustomAvatar(avatarData);
    toast({
      title: t('c.teacher.homeroom.seating.StudentDetailModal.8'),
      description: t('c.teacher.homeroom.seating.StudentDetailModal.9', { studentName, name: preset.name }),
    });
  };

  const handleResetToDefaultPhoto = () => {
    saveCustomAvatar(classKey, studentId, null);
    setCustomAvatar(null);
    toast({
      title: t('c.teacher.homeroom.seating.StudentDetailModal.10'),
      description: t('c.teacher.homeroom.seating.StudentDetailModal.11', { studentName }),
    });
  };

  // 사용자 지정 사진/이미지 파일 업로드 및 자동 최적화
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.12'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.13'),
        variant: 'destructive',
      });
      return;
    }

    setIsUploading(true);
    try {
      // 1:1 규격(280x280) 중앙 크롭 및 자동 압축 (수십 KB로 최적화)
      const result = await optimizeStudentPhoto(file, 280, 0.85);

      const avatarData: CustomAvatarData = {
        type: 'url',
        value: result.dataUrl,
        name: '직접 등록한 사진',
        fileSize: result.optimizedSize,
        updatedAt: new Date().toISOString(),
      };

      saveCustomAvatar(classKey, studentId, avatarData);
      setCustomAvatar(avatarData);

      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.15'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.16', { originalSize: result.originalSize, optimizedSize: result.optimizedSize }),
      });
    } catch (err) {
      console.error('Image optimization failed:', err);
      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.17'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.18'),
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ─── 2. 숙제 토글 핸들러 ───
  const handleToggleHomework = async (hwId: string, currentStatus: boolean) => {
    try {
      await setHomeworkCheck(
        classKey,
        hwId,
        studentId,
        studentName,
        !currentStatus
      );
      toast({
        title: !currentStatus ? t('c.teacher.homeroom.seating.StudentDetailModal.19') : t('c.teacher.homeroom.seating.StudentDetailModal.20'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.21', { studentName }),
      });
    } catch (e) {
      console.error(e);
      toast({
        title: t('c.document_form.91'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.22'),
        variant: 'destructive',
      });
    }
  };

  // ─── 3. 칭찬 증감 핸들러 ───
  const handlePraiseChange = (delta: number, reason?: string) => {
    if (onPraiseChange) {
      onPraiseChange(targetSlot.id, delta);
      toast({
        title: delta > 0 ? t('c.teacher.homeroom.seating.StudentDetailModal.23', { delta }) : t('c.teacher.homeroom.seating.StudentDetailModal.24', { delta }),
        description: reason
          ? t('c.teacher.homeroom.seating.StudentDetailModal.25', { reason })
          : t('c.teacher.homeroom.seating.StudentDetailModal.26', { studentName }),
      });
    }
  };

  // ─── 4. 상담/관찰 기록 추가 핸들러 ───
  const handleAddConsultation = async () => {
    if (!newConsultContent.trim()) {
      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.27'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.28'),
        variant: 'destructive',
      });
      return;
    }

    setIsSubmittingConsult(true);
    try {
      await addBehaviorRecord(
        classKey,
        studentId,
        studentName,
        studentNum,
        newConsultContent.trim(),
        newConsultDate
      );
      setNewConsultContent('');
      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.29'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.30'),
      });
    } catch (e) {
      console.error(e);
      toast({
        title: t('c.document_form.10'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.31'),
        variant: 'destructive',
      });
    } finally {
      setIsSubmittingConsult(false);
    }
  };

  const handleDeleteConsultation = async (recordId: string) => {
    try {
      await deleteBehaviorRecord(classKey, recordId);
      toast({
        title: t('c.teacher.homeroom.seating.StudentDetailModal.32'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.33'),
      });
    } catch (e) {
      console.error(e);
      toast({
        title: t('p.inbox.29'),
        description: t('c.teacher.homeroom.seating.StudentDetailModal.34'),
        variant: 'destructive',
      });
    }
  };

  // 학생별 숙제 제출 통계
  const studentChecks = hwChecks.filter((c) => c.studentId === studentId);
  const checkedHwIds = new Set(studentChecks.filter((c) => c.checked).map((c) => c.hwId));
  const completedHwCount = homeworks.filter((h) => checkedHwIds.has(h.id)).length;
  const hwCompletionRate = homeworks.length > 0 ? Math.round((completedHwCount / homeworks.length) * 100) : 0;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        container={typeof document !== 'undefined' ? (document.fullscreenElement as HTMLElement) || undefined : undefined}
        className="sm:max-w-2xl p-0 overflow-hidden rounded-3xl border-2 border-slate-200 shadow-2xl bg-white max-h-[92vh] flex flex-col z-[99999]"
      >
        <DialogTitle className="sr-only">
          {classLabel ? t('c.teacher.homeroom.seating.StudentDetailModal.35', { classLabel, studentName }) : t('c.teacher.homeroom.seating.StudentDetailModal.36', { studentName })}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {t('c.teacher.homeroom.seating.StudentDetailModal.37', { studentName })}
        </DialogDescription>
        {/* ─── 상단 헤더 바 ─── */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white select-none shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {viewMode === 'MANAGE' ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setViewMode('CARD')}
                className="h-8 px-2 text-white hover:bg-white/20 -ml-2 gap-1 rounded-xl"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="text-xs font-bold">{t('c.teacher.homeroom.seating.StudentDetailModal.38')}</span>
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-sm font-black tracking-tight">
                  {classLabel ? t('c.teacher.homeroom.seating.StudentDetailModal.39', { classLabel }) : t('c.teacher.homeroom.seating.StudentDetailModal.40')}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pr-8">
            {viewMode === 'CARD' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode('MANAGE')}
                className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/25 border-white/30 text-white font-bold text-xs gap-1.5 shadow-xs transition-all"
              >
                <Settings className="w-4 h-4 text-amber-300" />
                <span>{t('c.teacher.homeroom.seating.StudentDetailModal.41')}</span>
              </Button>
            ) : (
              <Badge className="bg-amber-400 text-slate-900 font-black text-xs px-2.5 py-0.5 rounded-full">
                {t('c.teacher.homeroom.seating.StudentDetailModal.42')}
              </Badge>
            )}
          </div>
        </div>

        {/* ─── 본문 영역 (CARD vs MANAGE) ─── */}
        {viewMode === 'CARD' ? (
          /* ========================================================
             1. 학생 프로필 카드 (화면 가운데 크게, 이름과 사진이 잘 보임)
             ======================================================== */
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col items-center justify-between bg-gradient-to-b from-slate-50/60 to-white">
            <div className="w-full flex flex-col items-center">
              {/* 대형 프로필 사진 또는 커스텀 아바타 */}
              <div className="relative mb-4 group">
                {customAvatar ? (
                  customAvatar.type === 'url' ? (
                    <img
                      src={customAvatar.value}
                      alt={studentName}
                      className="w-56 h-56 sm:w-64 sm:h-64 lg:w-[272px] lg:h-[272px] rounded-[2rem] object-cover border-4 border-amber-300 shadow-xl transition-transform transform group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className={`w-56 h-56 sm:w-64 sm:h-64 lg:w-[272px] lg:h-[272px] rounded-[2rem] flex flex-col items-center justify-center border-4 shadow-xl transition-transform transform group-hover:scale-105 ${customAvatar.bgClass || 'bg-amber-100'} ${customAvatar.borderClass || 'border-amber-300'}`}
                    >
                      <span className="text-8xl sm:text-9xl select-none filter drop-shadow">
                        {customAvatar.emoji || '🦁'}
                      </span>
                      <span className="text-[11px] font-black mt-1 px-2 py-0.5 rounded-full bg-white/80 text-slate-800 shadow-2xs">
                        {customAvatar.name || t('c.teacher.homeroom.seating.StudentDetailModal.43')}
                      </span>
                    </div>
                  )
                ) : defaultPhotoUrl ? (
                  <img
                    src={defaultPhotoUrl}
                    alt={studentName}
                    className="w-56 h-56 sm:w-64 sm:h-64 lg:w-[272px] lg:h-[272px] rounded-[2rem] object-cover border-4 border-amber-300 shadow-xl transition-transform transform group-hover:scale-105"
                  />
                ) : (
                  <div
                    className={`w-56 h-56 sm:w-64 sm:h-64 lg:w-[272px] lg:h-[272px] rounded-[2rem] flex items-center justify-center font-black text-5xl sm:text-6xl border-4 shadow-xl text-white ${
                      isFemale ? 'bg-[#C30D23] border-rose-300' : 'bg-[#0E6EB8] border-blue-300'
                    }`}
                  >
                    {studentName.slice(-2)}
                  </div>
                )}

                {/* 학급 전용 아바타/사진 적용 중 배지 */}
                {customAvatar && (
                  <span className="absolute -top-2 -right-2 px-2.5 py-0.5 rounded-full bg-violet-600 text-white font-black text-[10px] shadow-md border-2 border-white">
                    {customAvatar.type === 'url' ? t('c.teacher.homeroom.seating.StudentDetailModal.44') : t('c.teacher.homeroom.seating.StudentDetailModal.43')}
                  </span>
                )}
              </div>

              {/* 학생 번호, 성명, 성별 배지 */}
              <div className="flex items-center gap-2.5 mb-1.5 flex-wrap justify-center">
                {studentNum && (
                  <Badge variant="outline" className="text-sm font-mono font-bold text-slate-500 bg-white px-2.5 py-0.5">
                    {t('c.teacher.homeroom.seating.StudentDetailModal.45', { studentNum })}
                  </Badge>
                )}
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {studentName}
                </h2>
                <Badge
                  className={`text-xs font-black px-2 py-0.5 rounded-md ${
                    isFemale
                      ? 'bg-rose-100 text-[#C30D23] border border-rose-200'
                      : 'bg-blue-100 text-[#0E6EB8] border border-blue-200'
                  }`}
                >
                  {isFemale ? t('c.teacher.homeroom.seating.StudentDetailModal.46') : t('c.teacher.homeroom.seating.StudentDetailModal.47')}
                </Badge>
              </div>

              {/* 소속 팀/모둠 정보 배지 */}
              {studentTeamInfo && (
                <div className="mt-1 mb-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black shadow-xs ${studentTeamInfo.theme.badge} text-white`}
                  >
                    {studentTeamInfo.isLeader && <span>👑</span>}
                    <span>{studentTeamInfo.teamName}</span>
                    {studentTeamInfo.isLeader && <span>{t('c.teacher.homeroom.seating.StudentDetailModal.48')}</span>}
                  </span>
                </div>
              )}

              {/* 좌석 정보 (분단 / 모둠) */}
              <p className="text-xs font-bold text-slate-400 mb-5">
                {targetSlot.groupId ? t('c.teacher.homeroom.seating.StudentDetailModal.50', { groupId: targetSlot.groupId }) : t('c.teacher.homeroom.seating.StudentDetailModal.51')} {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.49', { v: targetSlot.row + 1, v2: targetSlot.col + 1 })}
              </p>

              {/* ─── 칭찬 · 과제 제출 · 상담·관찰: 한 줄에 같은 크기로 세 블록 ─── */}
              <div className="w-full grid grid-cols-3 gap-3 mb-2 auto-rows-fr">
                {/* 칭찬 (성장 단계·점수·게이지·바로 주기) */}
                <div className={`p-3 rounded-2xl border-2 shadow-xs flex flex-col justify-between gap-2 min-w-0 ${praiseTier.cardBgClass} ${praiseTier.cardBorderClass}`}>
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-slate-600 min-w-0">
                    <span className="flex items-center gap-1 min-w-0">
                      <span className="text-base leading-none">{praiseTier.icon}</span>
                      <span className="font-black text-slate-800 truncate">{praiseTier.name}</span>
                    </span>
                    <span className="flex items-center gap-0.5 font-mono font-black text-amber-600 shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      {t('c.teacher.homeroom.seating.StudentDetailModal.52', { praisePoints })}
                    </span>
                  </div>
                  <div className="w-full bg-white/80 rounded-full h-2.5 p-0.5 border border-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(5, (praisePoints % 20) * 5))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => handlePraiseChange(1, '성실한 태도')}
                      className="h-7 px-1 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg gap-0.5 shadow-xs"
                      title={t('c.teacher.homeroom.seating.StudentDetailModal.55')}
                    >
                      <Plus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.53')}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handlePraiseChange(2, '훌륭한 참여')}
                      className="h-7 px-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg gap-0.5 shadow-xs"
                      title={t('c.teacher.homeroom.seating.StudentDetailModal.58')}
                    >
                      <Plus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.56')}
                    </Button>
                  </div>
                </div>

                {/* 과제 제출 */}
                <div
                  onClick={() => {
                    setViewMode('MANAGE');
                    setManageTab('HOMEWORK');
                  }}
                  className="p-3 bg-white rounded-2xl border-2 border-slate-200 shadow-xs hover:border-[#0E6EB8] hover:bg-blue-50/30 cursor-pointer transition-all flex flex-col justify-between gap-2 min-w-0"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-slate-500">
                    <span className="flex items-center gap-1 min-w-0">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{t('c.teacher.homeroom.seating.StudentDetailModal.59')}</span>
                    </span>
                    <span className="text-blue-600 font-bold shrink-0">{hwCompletionRate}%</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-black text-slate-900">{completedHwCount}</span>
                    <span className="text-xs text-slate-400">{t('c.teacher.homeroom.seating.StudentDetailModal.60', { length: homeworks.length })}</span>
                  </div>
                </div>

                {/* 상담·관찰 */}
                <div
                  onClick={() => {
                    setViewMode('MANAGE');
                    setManageTab('CONSULT');
                  }}
                  className="p-3 bg-white rounded-2xl border-2 border-slate-200 shadow-xs hover:border-emerald-500 hover:bg-emerald-50/30 cursor-pointer transition-all flex flex-col justify-between gap-2 min-w-0"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-slate-500">
                    <span className="flex items-center gap-1 min-w-0">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{t('c.teacher.homeroom.seating.StudentDetailModal.61')}</span>
                    </span>
                    <span className="text-emerald-600 font-bold shrink-0">{t('c.teacher.homeroom.seating.StudentDetailModal.62', { length: behaviors.length })}</span>
                  </div>
                  <div className="text-xs text-slate-600 line-clamp-2 font-medium">
                    {behaviors.length > 0 ? behaviors[0].content : t('c.teacher.homeroom.seating.StudentDetailModal.63')}
                  </div>
                </div>
              </div>
            </div>

            {/* 카드 하단 바로가기 버튼 */}
            <div className="w-full pt-4 border-t border-slate-100 flex items-center justify-between gap-2 mt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode('MANAGE');
                  setManageTab('AVATAR');
                }}
                className="flex-1 h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200 hover:bg-slate-100"
              >
                <Smile className="w-4 h-4 text-violet-500" />
                {t('c.teacher.homeroom.seating.StudentDetailModal.64')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode('MANAGE');
                  setManageTab('PRAISE');
                }}
                className="flex-1 h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200 hover:bg-slate-100"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                {t('c.teacher.homeroom.seating.StudentDetailModal.65')}
              </Button>
              <Button
                size="sm"
                onClick={() => setViewMode('MANAGE')}
                className="flex-1 h-9 rounded-xl font-bold text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
              >
                <Settings className="w-4 h-4 text-amber-300" />
                {t('c.teacher.homeroom.seating.StudentDetailModal.66')}
              </Button>
            </div>
          </div>
        ) : (
          /* ========================================================
             2. 수업·학생 관리 (톱니바퀴 모드): 4대 핵심 탭
             ======================================================== */
          <div className="flex-1 overflow-hidden flex flex-col bg-slate-50/50">
            {/* 학생 요약 서브 헤더 */}
            <div className="flex items-center justify-between px-6 py-2.5 bg-white border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-400">
                  {studentNum ? t('c.teacher.homeroom.seating.StudentDetailModal.45', { studentNum }) : ''}
                </span>
                <span className="font-black text-slate-900 text-base">{studentName}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                    isMale ? 'bg-blue-100 text-[#0E6EB8]' : 'bg-rose-100 text-[#C30D23]'
                  }`}
                >
                  {isMale ? t('p.parents.bus.apply.21') : t('p.parents.bus.apply.22')}
                </span>
              </div>

              {/* 4대 관리 서브 탭 바 */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setManageTab('AVATAR')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                    manageTab === 'AVATAR'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Smile className="w-3.5 h-3.5 text-violet-500" />
                  {t('c.teacher.homeroom.seating.StudentDetailModal.67')}
                </button>
                <button
                  type="button"
                  onClick={() => setManageTab('HOMEWORK')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                    manageTab === 'HOMEWORK'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-blue-500" />
                  {t('c.teacher.homeroom.seating.StudentDetailModal.68', { completedHwCount, length: homeworks.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setManageTab('PRAISE')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                    manageTab === 'PRAISE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  {t('c.teacher.homeroom.seating.StudentDetailModal.69', { praisePoints })}
                </button>
                <button
                  type="button"
                  onClick={() => setManageTab('CONSULT')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                    manageTab === 'CONSULT'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                  {t('c.teacher.homeroom.seating.StudentDetailModal.70', { length: behaviors.length })}
                </button>
              </div>
            </div>

            {/* 탭 본문 스크롤 영역 */}
            <div className="flex-1 overflow-y-auto p-6">
              {/* ────────────────────────────────────────────────────────
                  탭 1: 아바타 관리 (통합 계정 사진 보존, 학급 관리 전용)
                  ──────────────────────────────────────────────────────── */}
              {manageTab === 'AVATAR' && (
                <div className="space-y-4">
                  <div className="p-3.5 bg-violet-50/70 border border-violet-200 rounded-2xl flex items-start gap-3">
                    <div className="p-2 bg-violet-100 rounded-xl text-violet-700 shrink-0 mt-0.5">
                      <Smile className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-black text-violet-900 mb-0.5">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.71')}
                      </h4>
                      <p className="text-[11px] text-violet-700 leading-relaxed break-keep">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.72')}
                      </p>
                    </div>
                  </div>

                  {/* 현재 적용 상태 및 복원 버튼 */}
                  <div className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        {customAvatar ? (
                          customAvatar.type === 'url' ? (
                            <img
                              src={customAvatar.value}
                              alt={studentName}
                              className="w-14 h-14 rounded-2xl object-cover border-2 border-violet-400 shadow-xs"
                            />
                          ) : (
                            <div
                              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl border-2 shadow-xs ${customAvatar.bgClass || 'bg-amber-100'} ${customAvatar.borderClass || 'border-amber-300'}`}
                            >
                              {customAvatar.emoji || '🦁'}
                            </div>
                          )
                        ) : defaultPhotoUrl ? (
                          <img
                            src={defaultPhotoUrl}
                            alt={studentName}
                            className="w-14 h-14 rounded-2xl object-cover border-2 border-slate-200 shadow-xs"
                          />
                        ) : (
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-sm text-white ${
                              isMale ? 'bg-[#0E6EB8]' : 'bg-[#C30D23]'
                            }`}
                          >
                            {studentName.slice(-2)}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-500">{t('c.teacher.homeroom.seating.StudentDetailModal.73')}</span>
                          <span className="text-xs font-black text-slate-900">
                            {customAvatar ? customAvatar.name : t('c.teacher.homeroom.seating.StudentDetailModal.74')}
                          </span>
                          {customAvatar?.fileSize && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono text-emerald-700 border-emerald-300 bg-emerald-50">
                              {customAvatar.fileSize}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {customAvatar
                            ? customAvatar.type === 'url'
                              ? t('c.teacher.homeroom.seating.StudentDetailModal.75')
                              : t('c.teacher.homeroom.seating.StudentDetailModal.76')
                            : t('c.teacher.homeroom.seating.StudentDetailModal.77')}
                        </p>
                      </div>
                    </div>

                    {customAvatar && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResetToDefaultPhoto}
                        className="h-8 px-3 rounded-xl text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50 gap-1 shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {t('c.teacher.homeroom.seating.StudentDetailModal.78')}
                      </Button>
                    )}
                  </div>

                  {/* ─── 1. 사진 파일 직접 등록 (용량 자동 최적화) ─── */}
                  <div className="p-4 bg-white rounded-2xl border-2 border-dashed border-violet-200 hover:border-violet-400 transition-colors shadow-2xs">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageFileUpload}
                    />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0 mt-0.5">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h5 className="text-xs font-black text-slate-900">{t('c.teacher.homeroom.seating.StudentDetailModal.79')}</h5>
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] px-1.5 py-0 font-bold">
                              {t('c.teacher.homeroom.seating.StudentDetailModal.80')}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            {t('c.teacher.homeroom.seating.StudentDetailModal.81')}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        disabled={isUploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-9 px-4 rounded-xl text-xs font-black bg-violet-600 hover:bg-violet-700 text-white shrink-0 shadow-xs gap-1.5"
                      >
                        {isUploading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{t('c.teacher.homeroom.seating.StudentDetailModal.82')}</span>
                          </>
                        ) : (
                          <>
                            <Camera className="w-3.5 h-3.5" />
                            <span>{t('c.teacher.homeroom.seating.StudentDetailModal.83')}</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* ─── 2. 프리셋 캐릭터 아바타 그리드 (16종) ─── */}
                  <div>
                    <h5 className="text-xs font-black text-slate-700 mb-2.5 flex items-center gap-1">
                      <span>{t('c.teacher.homeroom.seating.StudentDetailModal.84')}</span>
                      <span className="text-slate-400 font-normal">{t('c.teacher.homeroom.seating.StudentDetailModal.85', { length: AVATAR_PRESETS.length })}</span>
                    </h5>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                      {AVATAR_PRESETS.map((preset) => {
                        const isSelected = customAvatar?.value === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectAvatarPreset(preset)}
                            className={`p-2.5 rounded-2xl border-2 flex flex-col items-center justify-center transition-all select-none cursor-pointer ${
                              isSelected
                                ? 'ring-2 ring-violet-500 ring-offset-2 border-violet-500 bg-violet-50/70 scale-105 shadow-md'
                                : `${preset.bgClass} ${preset.borderClass} hover:scale-105 hover:shadow-xs`
                            }`}
                          >
                            <span className="text-3xl mb-1 filter drop-shadow-xs">{preset.emoji}</span>
                            <span className="text-[10px] font-black text-slate-800 truncate w-full text-center">
                              {preset.name.split(' ')[1] || preset.name}
                            </span>
                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-violet-600 mt-1" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  탭 2: 과제 제출 상황 관리 (토글 및 제출 현황)
                  ──────────────────────────────────────────────────────── */}
              {manageTab === 'HOMEWORK' && (
                <div className="space-y-4">
                  {/* 진행률 카드 */}
                  <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-2xl flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-blue-900 mb-0.5">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.86', { completedHwCount, length: homeworks.length })}
                      </h4>
                      <p className="text-[11px] text-blue-700">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.87')}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-blue-600 font-mono">
                        {hwCompletionRate}%
                      </span>
                      <div className="text-[10px] font-bold text-slate-400">{t('c.teacher.homeroom.seating.StudentDetailModal.88')}</div>
                    </div>
                  </div>

                  {/* 과제 목록 */}
                  {homeworks.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-xs">
                      {t('c.teacher.homeroom.seating.StudentDetailModal.89')}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {homeworks.map((hw) => {
                        const check = hwChecks.find(
                          (c) => c.hwId === hw.id && c.studentId === studentId
                        );
                        const isChecked = Boolean(check?.checked);

                        return (
                          <div
                            key={hw.id}
                            className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between ${
                              isChecked
                                ? 'bg-white border-blue-200 shadow-2xs'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() => handleToggleHomework(hw.id, isChecked)}
                                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                                  isChecked
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-white border-2 border-slate-300 text-slate-300 hover:border-blue-400'
                                }`}
                              >
                                <Check className={`w-4 h-4 ${isChecked ? 'stroke-[3]' : ''}`} />
                              </button>
                              <div className="min-w-0">
                                <h5 className={`text-xs font-black truncate ${
                                  isChecked ? 'text-slate-900' : 'text-slate-600'
                                }`}>
                                  {hw.title}
                                </h5>
                                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                                  <span>{hw.dateWithDay || hw.date}</span>
                                  {hw.isTeacherConfirmed && (
                                    <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 text-emerald-600 border-emerald-300">
                                      {t('c.teacher.homeroom.seating.StudentDetailModal.90')}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>

                            <Button
                              size="sm"
                              variant={isChecked ? 'default' : 'outline'}
                              onClick={() => handleToggleHomework(hw.id, isChecked)}
                              className={`h-7 px-2.5 rounded-lg text-xs font-bold ${
                                isChecked
                                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                  : 'border-slate-300 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {isChecked ? t('p.parents.apply.51') : t('c.teacher.disease.StaffDiseaseHistory.20')}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  탭 3: 칭찬 현황 및 점수 부여/차감
                  ──────────────────────────────────────────────────────── */}
              {manageTab === 'PRAISE' && (
                <div className="space-y-5">
                  {/* 누적 칭찬 카드 */}
                  <div className={`p-4 rounded-2xl border-2 flex items-center justify-between ${praiseTier.cardBgClass} ${praiseTier.cardBorderClass}`}>
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{praiseTier.icon}</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-base font-black text-slate-900">{t('c.teacher.homeroom.seating.StudentDetailModal.91', { name: praiseTier.name })}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${praiseTier.badgeClass}`}>
                            {t('c.teacher.homeroom.seating.StudentDetailModal.52', { praisePoints })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t('c.teacher.homeroom.seating.StudentDetailModal.92', { Math: Math.max(0, 10 - (praisePoints % 10)) })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePraiseChange(-1, '칭찬 점수 조정')}
                        disabled={praisePoints <= 0}
                        className="h-8 px-2.5 rounded-xl border-slate-300 text-slate-600 hover:bg-slate-100 font-bold text-xs gap-1"
                      >
                        <Minus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.53')}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handlePraiseChange(1, '성실한 수업 태도')}
                        className="h-8 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs gap-1 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.53')}
                      </Button>
                    </div>
                  </div>

                  {/* 칭찬 사유 선택 퀵 버튼 (원클릭 가산) */}
                  <div>
                    <h5 className="text-xs font-black text-slate-700 mb-2 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      {t('c.teacher.homeroom.seating.StudentDetailModal.95')}
                    </h5>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {PRAISE_QUICK_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => handlePraiseChange(1, reason)}
                          className="p-3 bg-white rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 text-left transition-all shadow-2xs group flex items-center justify-between"
                        >
                          <span className="text-xs font-bold text-slate-800 group-hover:text-amber-800">
                            {reason}
                          </span>
                          <span className="text-[10px] font-black text-amber-600 bg-amber-100 px-1.5 py-0.2 rounded-md">
                            +1
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 추가 가산 (+2점, +5점) */}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">{t('c.teacher.homeroom.seating.StudentDetailModal.96')}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => handlePraiseChange(2, '모범 행동 특별 칭찬')}
                        className="h-8 px-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl gap-1 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.97')}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handlePraiseChange(5, '대단한 성취·선행')}
                        className="h-8 px-3 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-xl gap-1 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" /> {' '}{t('c.teacher.homeroom.seating.StudentDetailModal.99')}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* ────────────────────────────────────────────────────────
                  탭 4: 상담 및 관찰 일지 기록
                  ──────────────────────────────────────────────────────── */}
              {manageTab === 'CONSULT' && (
                <div className="space-y-4">
                  {/* 새 상담/관찰 기록 작성 폼 */}
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        {t('c.teacher.homeroom.seating.StudentDetailModal.101')}
                      </h4>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <Input
                          type="date"
                          value={newConsultDate}
                          onChange={(e) => setNewConsultDate(e.target.value)}
                          className="h-7 text-xs font-mono w-32 px-2 rounded-lg"
                        />
                      </div>
                    </div>

                    <Textarea
                      placeholder={t('c.teacher.homeroom.seating.StudentDetailModal.102')}
                      value={newConsultContent}
                      onChange={(e) => setNewConsultContent(e.target.value)}
                      rows={3}
                      className="text-xs rounded-xl resize-none"
                    />

                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        onClick={handleAddConsultation}
                        disabled={isSubmittingConsult || !newConsultContent.trim()}
                        className="h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-xs"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isSubmittingConsult ? t('c.teacher.inspection.InspectionForm.26') : t('c.teacher.homeroom.seating.StudentDetailModal.103')}
                      </Button>
                    </div>
                  </div>

                  {/* 이전 상담/관찰 기록 타임라인 리스트 */}
                  <div>
                    <h5 className="text-xs font-black text-slate-700 mb-2">
                      {t('c.teacher.homeroom.seating.StudentDetailModal.104', { length: behaviors.length })}
                    </h5>

                    {behaviors.length === 0 ? (
                      <div className="text-center py-8 text-slate-400 text-xs bg-white rounded-2xl border border-slate-100">
                        {t('c.teacher.homeroom.seating.StudentDetailModal.105')}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {behaviors.map((item) => (
                          <div
                            key={item.id}
                            className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs hover:border-slate-300 transition-all flex items-start justify-between gap-3"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge variant="outline" className="text-[10px] font-mono font-bold text-slate-500 bg-slate-50">
                                  {item.date}
                                </Badge>
                                {item.createdBy && (
                                  <span className="text-[10px] text-slate-400">
                                    {item.createdBy}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap font-medium">
                                {item.content}
                              </p>
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteConsultation(item.id)}
                              className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                              title={t('c.teacher.homeroom.seating.StudentDetailModal.106')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
