'use client';

import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { compressImage } from '@/lib/utils';
import { optimizeSignatureImage } from '@/lib/utils/imageOptimizer';
import { checkDrawnSignature } from '@/lib/signatureQuality';
import { useEffect, useState, useRef } from 'react';
import { SignaturePad, type SignaturePadRef } from './ui/signature-pad';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Loader2, AlertTriangle, User as UserIcon, Mail, Award, Eraser, Upload } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import type { UserProfile } from '@/lib/types';
import { saveUserProfile } from '@/lib/services/userService';
import { useTranslation } from '@/hooks/use-translation';

const ROLES = ['교사', '교감', '교장', '행정실장', '주무관', '담당', '강사'];
const ADMIN_EMAIL = 'beside1s@kshcm.net';

interface ProfileModalProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSaved?: () => void;
}

export function ProfileModal({ children, open: controlledOpen, onOpenChange: setControlledOpen, onSaved }: ProfileModalProps) {
  const { t } = useTranslation();
  const { user, profile, profileLoading, fetchProfile, updateProfile } = useAuth();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const setIsOpen = (open: boolean) => {
    if (isControlled) {
      setControlledOpen?.(open);
    } else {
      setInternalOpen(open);
    }
  };
  
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [sigPreview, setSigPreview] = useState('');
  const [signatureMode, setSignatureMode] = useState<'draw' | 'upload'>('draw');
  const sigCanvas = useRef<SignaturePadRef>(null);
  const [canvasEmpty, setCanvasEmpty] = useState(true);

  const clearSignature = () => {
    sigCanvas.current?.clear();
    setSigPreview('');
    setCanvasEmpty(true);
  };

  const isHardcodedAdmin = profile?.email === ADMIN_EMAIL;
  const effectiveIsAdmin = profile?.isAdmin || isHardcodedAdmin;
  
  const isTestUser = user?.uid?.startsWith('test_') || process.env.NODE_ENV === 'development';
  // 직책은 관리자만 정하므로, 직책이 비어 있어도 본인에게 입력 창을 띄우지 않는다
  const isProfileIncomplete = !profile?.name || (effectiveIsAdmin && !profile.role) || !profile.signature;

  useEffect(() => {
    if (profile) {
        setName(profile.name || '');
        setRole(profile.role || '');
        setSigPreview(profile.signature || '');
        setCanvasEmpty(true);
    }
  }, [profile, isOpen]);

  useEffect(() => {
    // 테스트 세션이거나 이미 프로필이 채워져 있으면 자동 팝업 안 함
    if (!profileLoading && user && !user.uid.startsWith('test_') && isProfileIncomplete && !isOpen) {
        setIsOpen(true);
    }
  }, [profileLoading, user, isProfileIncomplete, isOpen]);

  // [수정] 모달이 닫힐 때 body 스타일 강제 초기화 (먹통 현상 방지 핵심 코드)
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => {
        document.body.style.pointerEvents = '';
        document.body.style.overflow = '';
      }, 300);
    }
  }, [isOpen]);

  const handleSave = async () => {
    if (!user || !profile) return;

    setIsSaving(true);
    try {
      let finalSignature = profile.signature || '';
      
      if (signatureMode === 'draw') {
        if (sigCanvas.current && !sigCanvas.current.isEmpty()) {
          const canvasData = sigCanvas.current.toDataURL('image/png');
          // 한 획·점처럼 너무 작은 서명은 결재·출근부 도장 자리에 "|"처럼 보이므로 다시 그리게 한다
          const problem = await checkDrawnSignature(canvasData);
          if (problem) {
            toast({ variant: 'destructive', title: t('c.profile_modal.2'), description: problem });
            setIsSaving(false);
            return;
          }
          const opt = await optimizeSignatureImage(canvasData);
          finalSignature = opt.dataUrl;
        } else {
          finalSignature = sigPreview || profile.signature || '';
        }
      } else {
        if (sigPreview && sigPreview !== profile.signature) {
          const opt = await optimizeSignatureImage(sigPreview);
          finalSignature = opt.dataUrl;
        } else {
          finalSignature = sigPreview || profile.signature || '';
        }
      }
      
      const updatedProfileData: Partial<UserProfile> = {
        name: name || profile.name || '강지욱',
        signature: finalSignature || '',
        // 직책은 관리자만 바꿀 수 있다. 관리자 표시는 여기서 저장하지 않는다(사용자 관리에서만 변경).
        ...(effectiveIsAdmin ? { role: role || profile.role || '교사' } : {}),
      };
      
      try {
        const result = await saveUserProfile(user.uid, user.email!, updatedProfileData);
        if (result.success) {
          if (typeof updateProfile === 'function') {
            updateProfile(updatedProfileData);
          }
          if (typeof fetchProfile === 'function') {
            await fetchProfile(user).catch(() => {});
          }
          toast({ title: t('c.profile_modal.4') });
        } else {
          throw new Error(result.error || t('c.profile_modal.5'));
        }
      } catch (dbErr: any) {
        console.warn("[ProfileModal] DB sync skipped, applying local session profile:", dbErr);
        if (typeof updateProfile === 'function') {
          updateProfile(updatedProfileData);
        }
        toast({ title: t('c.profile_modal.6'), description: t('c.profile_modal.7') });
      }

      setIsOpen(false);
      onSaved?.();
    } catch (error: any) {
       console.error('[ProfileModal] save failed:', error);
       toast({
          variant: 'destructive',
          title: t('c.profile_modal.8'),
          description: error?.message || t('c.profile_modal.9'),
        });
    } finally {
      setIsSaving(false);
    }
  };
  
  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      try {
        const opt = await optimizeSignatureImage(file);
        setSigPreview(opt.dataUrl);
        toast({
          title: t('c.profile_modal.10'),
          description: t('c.profile_modal.11', { originalSize: opt.originalSize, optimizedSize: opt.optimizedSize }),
        });
      } catch (err) {
        const reader = new FileReader();
        reader.onloadend = () => setSigPreview(reader.result as string);
        reader.readAsDataURL(file);
      }
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (isProfileIncomplete && !open && !isControlled) {
      toast({
        variant: "destructive",
        title: t('c.profile_modal.12'),
        description: t('c.profile_modal.13')
      });
      return; 
    }
    setIsOpen(open);
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {children && (
        <DialogTrigger asChild>
          {children}
        </DialogTrigger>
      )}
      <DialogContent className="max-w-lg sm:max-w-xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl border shadow-2xl">
        {/* 고정 헤더 */}
        <DialogHeader className="p-5 sm:p-6 pb-3 border-b bg-card shrink-0">
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <UserIcon className="w-5 h-5 text-primary" />
            {t('c.profile_modal.14')}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-muted-foreground truncate">
            {t('c.profile_modal.15')}
          </DialogDescription>
        </DialogHeader>

        {/* 스크롤 가능한 본문 영역 */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {isProfileIncomplete && (
            <Alert variant="destructive" className="py-2.5">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs font-semibold">
                {t('c.profile_modal.16')}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 성명 */}
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <UserIcon className="h-3.5 w-3.5 text-primary" /> {' '}{t('c.profile_modal.17')}
              </Label>
              <Input 
                id="name" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                className="h-10 text-sm font-semibold" 
                placeholder={t('c.profile_modal.18')}
              />
            </div>

            {/* 직책 */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-primary" /> {' '}{t('ui.header.position')}
              </Label>
              {effectiveIsAdmin ? (
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger className="h-10 text-sm font-semibold">
                    <SelectValue placeholder={t('c.profile_modal.19')} />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from(new Set([...ROLES, ...(role ? [role] : [])])).map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <div className="h-10 px-3 bg-muted/50 rounded-md border flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">{role || t('c.document_form.166')}</span>
                  <span className="text-[10px] text-muted-foreground">{t('c.profile_modal.20')}</span>
                </div>
              )}
            </div>
          </div>

          {/* 이메일 (읽기 전용) */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-primary" /> {' '}{t('c.profile_modal.21')}
            </Label>
            <div className="h-10 px-3 bg-muted/40 rounded-md border flex items-center">
              <span className="text-xs sm:text-sm text-slate-600 font-mono">{profile?.email}</span>
            </div>
          </div>

          {/* 전자 서명 영역 */}
          <div className="space-y-2 pt-1 border-t">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-700">{t('c.profile_modal.22')}</Label>
              {sigPreview && (
                <Button 
                  type="button" 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => {
                    setSigPreview('');
                    setSignatureMode('draw');
                  }}
                  className="h-7 text-xs text-primary hover:text-primary/90 px-2 font-semibold"
                >
                  {t('c.profile_modal.23')}
                </Button>
              )}
            </div>

            {sigPreview ? (
              <div className="flex flex-col items-center gap-2 p-3 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <div className="p-2 border rounded-lg bg-white flex items-center justify-center relative w-full h-28 shadow-sm">
                  <span className="text-gray-200 absolute font-serif text-4xl opacity-40 select-none">{t('c.profile_modal.24')}</span>
                  <img src={sigPreview} alt={t('c.profile_modal.25')} className="max-h-20 max-w-[80%] object-contain z-10" />
                </div>
                <p className="text-[11px] text-muted-foreground text-center">
                  {t('c.profile_modal.26')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex justify-between items-center bg-muted p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSignatureMode('draw')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${signatureMode === 'draw' ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'}`}
                  >
                    {t('c.profile_modal.27')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignatureMode('upload')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${signatureMode === 'upload' ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'}`}
                  >
                    {t('c.profile_modal.28')}
                  </button>
                </div>

                {signatureMode === 'draw' ? (
                  <div className="space-y-2">
                    <div className="flex justify-between items-center px-1">
                      <span className="text-[11px] text-muted-foreground">{t('c.profile_modal.29')}</span>
                      <Button variant="ghost" size="sm" onClick={clearSignature} className="h-6 px-2 text-muted-foreground text-xs hover:text-foreground">
                        <Eraser className="h-3 w-3 mr-1" /> {' '}{t('c.profile_modal.30')}
                      </Button>
                    </div>
                    <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white overflow-hidden relative h-32 w-full shadow-inner" style={{ touchAction: 'none' }}>
                      <SignaturePad 
                        ref={sigCanvas}
                        penColor="#000000"
                        lineWidth={2.5}
                        className="w-full h-full cursor-crosshair"
                        onChange={(empty) => setCanvasEmpty(empty)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl text-center h-32 flex items-center justify-center bg-slate-50 hover:bg-slate-100/60 transition-colors">
                    <Input type="file" id="sig-upload" accept="image/png, image/jpeg" onChange={onFileChange} className="hidden" />
                    <Label htmlFor="sig-upload" className="cursor-pointer w-full h-full flex items-center justify-center">
                      <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                        <Upload className="w-5 h-5 text-primary opacity-80" />
                        <span className="text-xs font-bold text-slate-700">{t('c.profile_modal.31')}</span>
                        <span className="text-[10px] text-slate-400">{t('c.profile_modal.32')}</span>
                      </div>
                    </Label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 하단 고정 버튼 영역 */}
        <DialogFooter className="p-4 bg-muted/40 border-t flex flex-row items-center justify-end gap-2 shrink-0">
          <Button variant="outline" type="button" onClick={() => setIsOpen(false)} className="h-9 text-xs font-semibold">
            {t('c.profile_modal.33')}
          </Button>
          <Button onClick={handleSave} disabled={isSaving} className="h-9 text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
            {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {t('c.profile_modal.34')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}