'use client';

import React, { useState, useRef } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Eraser, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { compressImage } from '@/lib/utils';
import { optimizeSignatureImage } from '@/lib/utils/imageOptimizer';
import { useToast } from '@/hooks/use-toast';
import { getDb } from '@/lib/firebase';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { findTeacherEmail, updateCachedSignature } from '@/lib/teachers/teacherRegistry';
import { checkDrawnSignature } from '@/lib/signatureQuality';
import { useTranslation } from '@/hooks/use-translation';

interface SignatureRegisterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacherName: string;
  teacherEmail?: string;
  courseId?: string;
  onSuccess: (savedSignatureUrl: string) => void;
}

export function SignatureRegisterModal({
  open,
  onOpenChange,
  teacherName,
  teacherEmail = '',
  courseId = '',
  onSuccess
}: SignatureRegisterModalProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const sigCanvas = useRef<any>(null);

  const [signatureMode, setSignatureMode] = useState<'draw' | 'upload'>('draw');
  const [sigPreview, setSigPreview] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const clearSignature = () => {
    if (sigCanvas.current) {
      sigCanvas.current.clear();
    }
    setSigPreview('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        variant: 'destructive',
        title: t('c.afterschool.teacher.SignatureRegisterModal.1'),
        description: t('c.afterschool.teacher.SignatureRegisterModal.2')
      });
      return;
    }

    try {
      const opt = await optimizeSignatureImage(file);
      setSigPreview(opt.dataUrl);
      toast({
        title: t('c.profile_modal.10'),
        description: t('c.afterschool.teacher.SignatureRegisterModal.3', { originalSize: opt.originalSize, optimizedSize: opt.optimizedSize }),
      });
    } catch {
      const reader = new FileReader();
      reader.onload = (event) => {
        setSigPreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async () => {
    let finalSignature = sigPreview;

    if (signatureMode === 'draw' && !finalSignature) {
      if (sigCanvas.current && !sigCanvas.current.isEmpty()) {
        const rawDrawn = sigCanvas.current.getTrimmedCanvas().toDataURL('image/png');
        // 한 획·점처럼 너무 작은 서명은 도장 자리에 "|"처럼 보이므로 다시 그리게 한다
        const problem = await checkDrawnSignature(rawDrawn);
        if (problem) {
          toast({ variant: 'destructive', title: t('c.profile_modal.2'), description: problem });
          return;
        }
        const opt = await optimizeSignatureImage(rawDrawn);
        finalSignature = opt.dataUrl;
      }
    }

    if (!finalSignature) {
      toast({
        variant: 'destructive',
        title: t('p.teacher.homeroom.35'),
        description: t('c.afterschool.teacher.SignatureRegisterModal.4')
      });
      return;
    }

    setIsSaving(true);
    try {
      // 1. 시스템 설정(사용자 관리)의 그 강사 계정에 서명 저장 (강좌에 연결된 이메일 → 없으면 이름으로 찾기)
      const targetEmail = teacherEmail.trim().toLowerCase() || (await findTeacherEmail({ name: teacherName }));
      if (targetEmail) {
        const userRef = doc(getDb(), 'users', targetEmail);
        await setDoc(userRef, { signature: finalSignature, updatedAt: new Date().toISOString() }, { merge: true });
      }
      updateCachedSignature(targetEmail, teacherName, finalSignature);

      // 2. 이미 상신된 이 강좌의 증빙서류에도 이 강사 칸 서명 반영
      if (courseId) {
        const snap = await getDocs(query(collection(getDb(), 'afterschool_approval_docs'), where('courseId', '==', courseId)));
        await Promise.all(snap.docs.map((d) =>
          setDoc(d.ref, { instructorSignatures: { [teacherName.trim()]: finalSignature } }, { merge: true })
        ));
      }

      toast({
        title: t('c.afterschool.teacher.SignatureRegisterModal.5'),
        description: t('c.afterschool.teacher.SignatureRegisterModal.6', { teacherName })
      });

      onSuccess(finalSignature);
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.afterschool.teacher.SignatureRegisterModal.7'),
        description: err?.message || t('c.afterschool.teacher.SignatureRegisterModal.8')
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-6">
        <DialogHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0" />
            <DialogTitle className="text-base font-bold text-slate-900">
              {t('c.afterschool.teacher.SignatureRegisterModal.9')}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500">
            {t('c.afterschool.teacher.SignatureRegisterModal.10')}{' '} <strong className="text-slate-800">{teacherName}</strong> {' '}{t('c.afterschool.teacher.SignatureRegisterModal.11')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2 text-xs">
          {/* 모드 선택 */}
          <div className="flex justify-between items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSignatureMode('draw');
                setSigPreview('');
              }}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${signatureMode === 'draw' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'}`}
            >
              {t('c.afterschool.teacher.SignatureRegisterModal.12')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSignatureMode('upload');
                setSigPreview('');
              }}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${signatureMode === 'upload' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'}`}
            >
              {t('c.afterschool.teacher.SignatureRegisterModal.13')}
            </button>
          </div>

          {signatureMode === 'draw' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center px-1">
                <span className="text-[11px] text-slate-500">{t('c.afterschool.teacher.SignatureRegisterModal.14')}</span>
                <Button variant="ghost" size="sm" onClick={clearSignature} className="h-6 px-2 text-slate-500 text-xs hover:text-slate-800">
                  <Eraser className="h-3 w-3 mr-1" /> {' '}{t('c.afterschool.teacher.SignatureRegisterModal.15')}
                </Button>
              </div>
              <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white overflow-hidden touch-none relative h-36 w-full flex items-center justify-center shadow-inner">
                <SignatureCanvas 
                  ref={sigCanvas}
                  canvasProps={{ 
                    className: 'w-full h-full cursor-crosshair touch-none' 
                  }}
                  backgroundColor="rgba(255,255,255,0)"
                  penColor="#b91c1c"
                />
              </div>
            </div>
          )}

          {signatureMode === 'upload' && (
            <div className="space-y-2">
              <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 bg-slate-50/50 hover:bg-slate-50 transition">
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={handleImageUpload} 
                  id="teacher-signature-file" 
                  className="hidden" 
                />
                <Label htmlFor="teacher-signature-file" className="cursor-pointer flex flex-col items-center gap-2 text-center w-full">
                  <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-indigo-600 hover:underline">{t('c.afterschool.teacher.SignatureRegisterModal.16')}</span>
                    <p className="text-[11px] text-slate-400 mt-0.5">{t('c.afterschool.teacher.SignatureRegisterModal.17')}</p>
                  </div>
                </Label>
              </div>

              {sigPreview && (
                <div className="p-3 border rounded-xl bg-white flex items-center justify-center relative h-28">
                  <img src={sigPreview} alt={t('c.afterschool.teacher.SignatureRegisterModal.18')} className="max-h-24 max-w-[80%] object-contain" />
                </div>
              )}
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
            {t('c.afterschool.teacher.SignatureRegisterModal.19')}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs font-semibold"
          >
            {t('cancel')}
          </Button>
          <Button 
            size="sm" 
            onClick={handleSave}
            disabled={isSaving}
            className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {isSaving ? t('c.teacher.inspection.InspectionForm.26') : t('c.afterschool.teacher.SignatureRegisterModal.20')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
