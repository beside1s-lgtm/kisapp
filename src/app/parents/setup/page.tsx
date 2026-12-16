'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Eraser, Save, Upload, Pencil, MapPin } from 'lucide-react';
import { SignaturePad, type SignaturePadRef } from '@/components/ui/signature-pad';
import { storage } from '@/lib/firebase';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { saveUserProfile } from '@/lib/services/userService';
import { getDestinations } from '@/lib/kisbus';
import { syncParentResidenceToKisbus } from '@/lib/kisbus/students';
import type { Destination } from '@/lib/kisbus/types';
import { Combobox } from '@/components/ui/combobox';
import { onDocConfigUpdate } from '@/lib/services/settingsService';
import type { DocConfig } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

async function hashPIN(pin: string) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoder = new TextEncoder();
      const data = encoder.encode(pin);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      console.warn('crypto.subtle.digest failed, using fallback', e);
    }
  }
  // Fallback for non-secure contexts (HTTP)
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    const char = pin.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

export default function ParentsSetupPage() {
  const { t } = useTranslation();
  const { user, profile, fetchProfile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [parentName, setParentName] = useState('');
  const [parentRelation, setParentRelation] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentGrade, setStudentGrade] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [address, setAddress] = useState('');
  const [residenceDestinationId, setResidenceDestinationId] = useState<string | null>(null);
  const [isCustomAddress, setIsCustomAddress] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [docConfig, setDocConfig] = useState<DocConfig | null>(null);

  useEffect(() => {
    const unsub = onDocConfigUpdate((cfg) => {
      setDocConfig(cfg as DocConfig);
    });
    return () => unsub();
  }, []);

  const requirePin = docConfig ? docConfig.requireParentPin !== false : true;

  useEffect(() => {
    getDestinations().then(data => {
      const sorted = (data || []).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
      setDestinations(sorted);
    }).catch(console.error);
  }, []);

  const destinationOptions = useMemo(() => {
    return destinations.map(d => ({
      value: d.id,
      label: d.name
    }));
  }, [destinations]);

  const handleSelectDestination = (destId: string | null) => {
    setResidenceDestinationId(destId);
    if (destId) {
      const selected = destinations.find(d => d.id === destId);
      if (selected) {
        setAddress(selected.name);
      }
    } else {
      setAddress('');
    }
  };
  
  useEffect(() => {
    if (profile) {
      if (profile.parentName && !parentName) setParentName(profile.parentName);
      if ((profile as any).parentRelation && !parentRelation) setParentRelation((profile as any).parentRelation);
      if (profile.parentPhone && !phone) setPhone(profile.parentPhone);
      if (profile.studentName && !studentName) setStudentName(profile.studentName);
      if (profile.studentGrade && !studentGrade) setStudentGrade(profile.studentGrade);
      if (profile.studentClass && !studentClass) setStudentClass(profile.studentClass);
      if (profile.studentNumber && !studentNumber) setStudentNumber(profile.studentNumber);
      if (profile.residenceDestinationId && !residenceDestinationId) {
        setResidenceDestinationId(profile.residenceDestinationId);
        setIsCustomAddress(false);
      }
      if (profile.address && !address) {
        setAddress(profile.address);
        if (!profile.residenceDestinationId) {
          setIsCustomAddress(true);
        }
      }
      if (profile.parentSignature && !uploadedSignatureUrl) {
        setUploadedSignatureUrl(profile.parentSignature);
        setSignatureMode('upload');
      }
    }
  }, [profile]);

  const sigCanvas = useRef<SignaturePadRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [signatureMode, setSignatureMode] = useState<'draw' | 'upload'>('draw');
  const [uploadedSignatureUrl, setUploadedSignatureUrl] = useState<string | null>(null);

  const clearSignature = () => {
    sigCanvas.current?.clear();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const TARGET_WIDTH = 600;
        const TARGET_HEIGHT = 300;
        canvas.width = TARGET_WIDTH;
        canvas.height = TARGET_HEIGHT;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const scale = Math.min(TARGET_WIDTH / img.width, TARGET_HEIGHT / img.height);
        const drawWidth = img.width * scale;
        const drawHeight = img.height * scale;
        const x = (TARGET_WIDTH - drawWidth) / 2;
        const y = (TARGET_HEIGHT - drawHeight) / 2;
        
        ctx.drawImage(img, x, y, drawWidth, drawHeight);

        const imageData = ctx.getImageData(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          if (r > 200 && g > 200 && b > 200) {
            data[i + 3] = 0; 
          }
        }
        ctx.putImageData(imageData, 0, 0);

        setUploadedSignatureUrl(canvas.toDataURL('image/png'));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!user || !profile) return;
    
    if (!phone || phone.length < 10) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.1') });
      return;
    }

    if (!parentName.trim()) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.2') });
      return;
    }

    if (!parentRelation) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.3') });
      return;
    }

    if (!studentName.trim()) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.4') });
      return;
    }

    if (!studentGrade || !studentClass || !studentNumber) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.5') });
      return;
    }
    
    if (requirePin) {
      if (!profile.hashedPin || pin) {
        if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
          toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.6') });
          return;
        }
        
        if (pin !== confirmPin) {
          toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.apply.41') });
          return;
        }
      }
    }

    if (signatureMode === 'draw' && sigCanvas.current?.isEmpty()) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.7') });
      return;
    }
    
    if (signatureMode === 'upload' && !uploadedSignatureUrl) {
      toast({ variant: 'destructive', title: t('c.document_view.9'), description: t('p.parents.setup.8') });
      return;
    }

    setIsSaving(true);
    try {
      // 1. PIN 해싱 (requirePin이 false이면 undefined, 신규 입력 없으면 기존 값 유지)
      const hashedPin = requirePin 
        ? (pin ? await hashPIN(pin) : profile.hashedPin) 
        : undefined;
      
      // 2. 서명 데이터 추출 (SignaturePad 자체 트림 toDataURL 사용으로 p is not a function 원천 방지)
      const signatureDataUrl = signatureMode === 'draw' 
        ? sigCanvas.current!.toDataURL('image/png')
        : uploadedSignatureUrl!;
      
      const signatureUrl = signatureDataUrl;
      
      // 3. 목적지 및 주소 처리 (미입력 허용)
      const finalDestId = !isCustomAddress && residenceDestinationId ? residenceDestinationId : undefined;
      const finalAddress = address.trim() || undefined;

      // 4. 프로필 저장
      const res = await saveUserProfile(user.uid, user.email!, {
        parentPhone: phone,
        hashedPin,
        parentSignature: signatureUrl,
        parentName: parentName.trim(),
        parentRelation: parentRelation.trim(),
        studentName: studentName.trim(),
        studentGrade,
        studentClass,
        studentNumber,
        address: finalAddress,
        residenceDestinationId: finalDestId,
      });

      if (res.success) {
        // 5. 스쿨버스 목적지 및 학생 레코드 실시간 동기화 (논블로킹)
        if (finalDestId || finalAddress) {
          syncParentResidenceToKisbus({
            studentName: studentName.trim(),
            studentGrade,
            studentClass,
            studentNumber,
            phone,
            parentEmail: user.email || undefined,
            residenceDestinationId: finalDestId,
            address: finalAddress,
          }).catch((syncErr) => console.warn('[SetupPage] kisbus sync warning:', syncErr));
        }

        toast({ title: t('p.parents.setup.9'), description: t('p.parents.setup.10') });
        await fetchProfile(user);
        router.push('/parents');
      } else {
        throw new Error(res.error);
      }
    } catch (error: any) {
      console.error('Setup failed:', error);
      toast({ variant: 'destructive', title: t('p.parents.setup.11'), description: error.message || t('p.parents.setup.12') });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-4 px-3 sm:py-8 sm:px-4">
      <div className="bg-card rounded-xl shadow-sm border p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-8">
        <div className="text-center space-y-1 sm:space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold font-headline">{t('p.parents.setup.13')}</h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            {t('p.parents.setup.14')}
          </p>
        </div>

        <div className="space-y-3 sm:space-y-4">
          {/* 학부모 정보 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="parentName" className="text-xs sm:text-sm font-bold">{t('p.parents.setup.15')}{' '} <span className="text-red-500">*</span></Label>
              <Input 
                id="parentName" 
                placeholder={t('student.name_placeholder')} 
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                className="h-9 sm:h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="parentRelation" className="text-xs sm:text-sm font-bold">{t('p.parents.setup.16')}{' '} <span className="text-red-500">*</span></Label>
              <select
                id="parentRelation"
                value={parentRelation}
                onChange={(e) => setParentRelation(e.target.value)}
                className="flex h-9 sm:h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <option value="">{t('p.parents.setup.17')}</option>
                <option value="부">{t('p.parents.setup.18')}</option>
                <option value="모">{t('p.parents.setup.19')}</option>
                <option value="조부">{t('p.parents.setup.20')}</option>
                <option value="조모">{t('p.parents.setup.21')}</option>
                <option value="기타">{t('p.parents.setup.22')}</option>
              </select>
            </div>
          </div>

          {/* 학생 정보 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="studentName" className="text-xs sm:text-sm font-bold">{t('p.parents.setup.23')}{' '} <span className="text-red-500">*</span></Label>
              <Input 
                id="studentName" 
                placeholder={t('student.name_placeholder')} 
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="h-9 sm:h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone" className="text-xs sm:text-sm font-bold">{t('teacher_afterschool.th_parent_contact')}{' '} <span className="text-red-500">*</span></Label>
              <Input 
                id="phone" 
                type="tel" 
                placeholder="010-0000-0000" 
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^0-9-]/g, ''))}
                className="h-9 sm:h-10 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="studentGrade" className="text-xs sm:text-sm font-bold">{t('student.grade')}</Label>
              <Input 
                id="studentGrade" 
                type="number"
                placeholder="5" 
                value={studentGrade}
                onChange={(e) => setStudentGrade(e.target.value)}
                className="h-9 sm:h-10 text-sm text-center"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="studentClass" className="text-xs sm:text-sm font-bold">{t('student.class')}</Label>
              <Input 
                id="studentClass" 
                type="number"
                placeholder="1" 
                value={studentClass}
                onChange={(e) => setStudentClass(e.target.value)}
                className="h-9 sm:h-10 text-sm text-center"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="studentNumber" className="text-xs sm:text-sm font-bold">{t('student.number')}</Label>
              <Input 
                id="studentNumber" 
                type="number"
                placeholder="15" 
                value={studentNumber}
                onChange={(e) => setStudentNumber(e.target.value)}
                className="h-9 sm:h-10 text-sm text-center"
              />
            </div>
          </div>

          {/* 등하교 목적지 및 스쿨버스 정류장 (선택 입력) */}
          <div className="space-y-2 bg-indigo-50/50 p-3.5 sm:p-4 rounded-xl border border-indigo-100">
            <div className="flex items-center justify-between">
              <Label className="text-xs sm:text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-indigo-600" />
                <span>{t('p.parents.setup.24')}</span>
                <span className="text-[11px] font-normal text-slate-500">{t('p.parents.setup.25')}</span>
              </Label>
              <button
                type="button"
                onClick={() => {
                  const nextState = !isCustomAddress;
                  setIsCustomAddress(nextState);
                  if (nextState) {
                    setResidenceDestinationId(null);
                  }
                }}
                className="text-[11px] text-indigo-700 hover:text-indigo-900 font-semibold underline"
              >
                {isCustomAddress ? t('p.parents.setup.26') : t('p.parents.setup.27')}
              </button>
            </div>

            {!isCustomAddress ? (
              <div className="space-y-1.5">
                <Combobox 
                  options={destinationOptions}
                  value={residenceDestinationId}
                  onSelect={handleSelectDestination}
                  placeholder={t('p.parents.setup.28')}
                />
                {residenceDestinationId && (
                  <div className="flex items-center justify-between px-1 text-xs text-emerald-700 font-medium bg-emerald-50/80 py-1 rounded">
                    <span>{t('p.parents.setup.29')}{' '} <b>{address}</b></span>
                    <button
                      type="button"
                      onClick={() => handleSelectDestination(null)}
                      className="text-slate-400 hover:text-slate-600 text-[11px] underline"
                    >
                      {t('p.parents.setup.30')}
                    </button>
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  {t('p.parents.setup.31')}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Input
                  placeholder={t('p.parents.setup.32')}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-9 sm:h-10 text-sm bg-white"
                />
                <p className="text-[11px] text-slate-500">
                  {t('p.parents.setup.33')}
                </p>
              </div>
            )}
          </div>

          {/* PIN (PIN 인증이 활성화된 경우에만 표시) */}
          {requirePin && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pin" className="text-xs sm:text-sm font-bold">{t('p.parents.setup.34')}</Label>
                <Input 
                  id="pin" 
                  type="password" 
                  maxLength={4} 
                  placeholder="****" 
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                  className="h-9 sm:h-10 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPin" className="text-xs sm:text-sm font-bold">{t('p.parents.setup.35')}</Label>
                <Input 
                  id="confirmPin" 
                  type="password" 
                  maxLength={4} 
                  placeholder="****" 
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/[^0-9]/g, ''))}
                  className="h-9 sm:h-10 text-sm"
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex justify-between items-end mb-2">
              <Label>{t('p.parents.setup.36')}</Label>
              <div className="flex bg-muted p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSignatureMode('draw')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center transition-colors ${signatureMode === 'draw' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <Pencil className="w-3 h-3 mr-1" />
                  {t('p.parents.setup.37')}
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureMode('upload')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center transition-colors ${signatureMode === 'upload' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <Upload className="w-3 h-3 mr-1" />
                  {t('c.profile_modal.28')}
                </button>
              </div>
            </div>

            {signatureMode === 'draw' ? (
              <>
                <div className="flex justify-end mb-2">
                  <Button variant="ghost" size="sm" onClick={clearSignature} className="h-8 px-2 text-muted-foreground text-xs">
                    <Eraser className="h-4 w-4 mr-1" /> {' '}{t('p.parents.setup.38')}
                  </Button>
                </div>
                <div className="border-2 border-dashed rounded-lg bg-white overflow-hidden relative shadow-inner" style={{ height: '200px', touchAction: 'none' }}>
                  <SignaturePad 
                    ref={sigCanvas}
                    penColor="#000000"
                    lineWidth={2.5}
                    className="w-full h-full cursor-crosshair"
                  />
                </div>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  {t('p.parents.setup.39')}
                </p>
              </>
            ) : (
              <div className="space-y-4">
                <div 
                  className="border-2 border-dashed rounded-lg bg-muted/30 overflow-hidden relative flex flex-col items-center justify-center cursor-pointer hover:bg-muted/50 transition-colors" 
                  style={{ height: '200px' }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadedSignatureUrl ? (
                    <img src={uploadedSignatureUrl} alt={t('p.parents.setup.40')} className="max-w-full max-h-full object-contain" />
                  ) : (
                    <div className="text-center p-6 flex flex-col items-center text-muted-foreground">
                      <Upload className="w-8 h-8 mb-2 opacity-50" />
                      <p className="text-sm font-medium">{t('p.parents.setup.41')}</p>
                      <p className="text-xs opacity-70 mt-1">{t('p.parents.setup.42')}</p>
                    </div>
                  )}
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                  />
                </div>
                {uploadedSignatureUrl && (
                  <div className="flex justify-center mt-2">
                    <Button variant="outline" size="sm" onClick={() => setUploadedSignatureUrl(null)}>
                      <Eraser className="h-4 w-4 mr-1" /> {' '}{t('p.parents.setup.43')}
                    </Button>
                  </div>
                )}
                <p className="text-xs text-muted-foreground text-center mt-2">
                  {t('p.parents.setup.44')}
                </p>
              </div>
            )}
          </div>
        </div>

        <Button 
          className="w-full h-12 text-lg" 
          onClick={handleSave} 
          disabled={isSaving}
        >
          {isSaving ? (
            <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> {' '}{t('p.parents.setup.45')}</>
          ) : (
            <><Save className="mr-2 h-5 w-5" /> {' '}{t('p.parents.setup.9')}</>
          )}
        </Button>
      </div>
    </div>
  );
}
