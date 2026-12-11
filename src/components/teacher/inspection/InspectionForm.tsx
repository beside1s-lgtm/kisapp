'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowRight, Eye, Loader2, PenLine, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProfileModal } from '@/components/profile-modal';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile } from '@/lib/types';
import type { InspectionData } from '@/lib/types/inspection';
import {
  computeTotals,
  emptyItem,
  emptyPayment,
  emptyVendor,
  MAX_INSPECTION_PHOTOS,
  MAX_RECEIPT_PHOTOS,
  validateInspection,
  type InspectionErrors,
  PHOTO_LIMIT_HINT,
} from '@/lib/inspection/inspectionRules';
import { submitInspection, uploadInspectionImage } from '@/lib/services/inspectionService';
import { InspectionBasicSection } from './InspectionBasicSection';
import { InspectionItemsSection } from './InspectionItemsSection';
import { InspectionReceiptSection } from './InspectionReceiptSection';
import { InspectionSheets } from './InspectionSheets';
import { FieldError } from './InspectionFieldBits';

export function createEmptyInspection(holder: string, witness?: { email: string; name: string } | null): InspectionData {
  const today = format(new Date(), 'yyyy-MM-dd');
  return {
    projectName: '',
    vendors: [emptyVendor(today)],
    inspectionDate: today,
    inspectorPosition: '교사',
    items: [emptyItem()],
    totalAmount: 0,
    photos: [],
    receiptMode: 'photo',
    receiptPhotos: [],
    payments: [emptyPayment(holder, 0)],
    witnessName: witness?.name || '',
    witnessEmail: witness?.email || '',
    witnessPosition: '교감',
  };
}

function SectionTitle({ no, title }: { no: number; title: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-base font-black text-slate-900">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{no}</span>
      {title}
    </h2>
  );
}

export function InspectionForm({
  profile,
  witness,
  initialData,
  defaultHolder,
  onSubmitted,
}: {
  profile: UserProfile;
  witness: { email: string; name: string } | null;
  /** 반려·복사 재작성 시 불러온 내용 */
  initialData: InspectionData | null;
  defaultHolder: string;
  onSubmitted: () => void;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<InspectionData>(() => initialData || createEmptyInspection(defaultHolder, witness));
  const [errors, setErrors] = useState<InspectionErrors>({});
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [paymentTouched, setPaymentTouched] = useState(!!initialData);
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setPaymentTouched(true);
      setErrors({});
    }
  }, [initialData]);

  // 결제가 1건이고 직접 고치지 않았으면 사용액 = 검수 합계
  const total = computeTotals(data.items).amount;
  useEffect(() => {
    if (paymentTouched) return;
    setData((d) => (d.payments.length === 1 && d.payments[0].amount !== total ? { ...d, payments: [{ ...d.payments[0], amount: total }] } : d));
  }, [total, paymentTouched]);

  const patch = (p: Partial<InspectionData>) => setData((d) => ({ ...d, ...p }));

  // 한 번 제출을 시도한 뒤에는 입력할 때마다 다시 검사 — 고친 칸의 붉은 표시가 바로 사라진다
  const [validateLive, setValidateLive] = useState(false);
  const hasSignature = !!profile.signature;
  const hasWitness = !!witness;
  useEffect(() => {
    if (validateLive) setErrors(validateInspection(data, { hasSignature, hasWitness }));
  }, [data, validateLive, hasSignature, hasWitness]);

  const uploadFiles = async (files: File[], kind: 'photo' | 'receipt', itemId?: string) => {
    const current = kind === 'photo' ? data.photos.length : data.receiptPhotos.length;
    const max = kind === 'photo' ? MAX_INSPECTION_PHOTOS : MAX_RECEIPT_PHOTOS;
    const room = max - current;
    if (room <= 0) {
      toast({ variant: 'destructive', title: `사진은 최대 ${max}장까지 올릴 수 있습니다.` });
      return;
    }
    const picked = files.slice(0, room);
    if (files.length > room) toast({ title: `최대 ${max}장까지만 올렸습니다.` });

    if (kind === 'photo') setUploadingItemId(itemId || null);
    else setReceiptUploading(true);
    try {
      for (const f of picked) {
        const photo = await uploadInspectionImage(f, profile.uid, kind, itemId);
        setData((d) =>
          kind === 'photo' ? { ...d, photos: [...d.photos, photo] } : { ...d, receiptPhotos: [...d.receiptPhotos, photo] }
        );
      }
      setErrors((prev) => {
        const next = { ...prev };
        if (kind === 'receipt') delete next.receiptPhotos;
        if (itemId) delete next[`item-${itemId}-photo`];
        return next;
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: '사진 올리기 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
    } finally {
      setUploadingItemId(null);
      setReceiptUploading(false);
    }
  };

  const previewInput = useMemo(
    () => ({
      data,
      inspectorName: profile.name,
      inspectorSignature: profile.signature || '',
      witnessName: witness?.name || '',
      witnessSignature: '',
    }),
    [data, profile.name, profile.signature, witness?.name]
  );

  const handleSubmit = async () => {
    const found = validateInspection(data, { hasSignature, hasWitness });
    setErrors(found);
    setValidateLive(true);
    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      const el = document.getElementById(`insp-${firstKey}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
      toast({ variant: 'destructive', title: '입력 내용을 확인해 주세요.', description: found[firstKey] });
      return;
    }
    if (!witness) return;
    setSubmitting(true);
    try {
      const res = await submitInspection({ data, profile, witness });
      if (!res.success) throw new Error(res.error || '상신하지 못했습니다.');
      toast({ title: '상신 완료', description: `교감(${witness.name}) 선생님께 결재를 요청했습니다.` });
      setData(createEmptyInspection(defaultHolder, witness));
      setPaymentTouched(false);
      setValidateLive(false);
      setErrors({});
      onSubmitted();
    } catch (e: any) {
      toast({ variant: 'destructive', title: '상신 실패', description: e?.message || '잠시 후 다시 시도해 주세요.' });
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || !!uploadingItemId || receiptUploading;

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="space-y-8 p-4 sm:p-6">
          <div>
            <SectionTitle no={1} title="기본 정보" />
            <InspectionBasicSection data={data} errors={errors} onChange={patch} />
          </div>
          <div>
            <SectionTitle no={2} title="검수 내역" />
            <p className="-mt-1 mb-3 text-xs font-semibold text-[#B01E23]">
              ※ 품목 금액 200만동 이상은 검수 사진 필수
              <span className="ml-2 font-normal text-slate-500">{PHOTO_LIMIT_HINT}</span>
            </p>
            <InspectionItemsSection
              data={data}
              errors={errors}
              uploadingItemId={uploadingItemId}
              onChange={patch}
              onAddPhotos={(itemId, files) => uploadFiles(files, 'photo', itemId)}
            />
          </div>
          <div>
            <SectionTitle no={3} title="영수증" />
            <InspectionReceiptSection
              data={data}
              errors={errors}
              uploading={receiptUploading}
              defaultHolder={defaultHolder}
              onChange={patch}
              onAddReceipts={(files) => uploadFiles(files, 'receipt')}
              onPaymentAmountEdited={() => setPaymentTouched(true)}
            />
          </div>
        </CardContent>
      </Card>

      {/* 결재선: 검수자(본인) → 입회자(교감) */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="space-y-2 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">검수자</span>
            <span className="font-bold">{profile.name}</span>
            {profile.signature ? (
              <span className="text-xs font-semibold text-emerald-700">서명 등록됨</span>
            ) : (
              <Button id="insp-signature" type="button" size="sm" variant="outline" className="h-9 gap-1 border-destructive text-destructive" onClick={() => setProfileModalOpen(true)}>
                <PenLine className="h-4 w-4" /> 서명 등록
              </Button>
            )}
            <ArrowRight className="h-4 w-4 text-slate-400" />
            <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">입회자</span>
            <span id="insp-witness" tabIndex={-1} className="font-bold">
              {witness ? `${witness.name} 교감` : '교감 미지정'}
            </span>
          </div>
          <FieldError message={errors.signature || errors.witness} />
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="h-11 gap-1.5 font-bold" onClick={() => setPreviewOpen(true)} disabled={busy}>
          <Eye className="h-4 w-4" /> 미리보기
        </Button>
        <Button type="button" className="h-11 gap-1.5 px-6 font-bold" onClick={handleSubmit} disabled={busy}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {submitting ? '상신 중...' : '교감 결재 요청'}
        </Button>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[92vh] max-w-[calc(210mm+3rem)] overflow-y-auto overscroll-contain p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>출력 미리보기</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-600">교감 결재가 끝나면 입회자 서명이 들어가고, 목록에서 [출력] 한 번으로 모두 인쇄됩니다.</p>
          <InspectionSheets input={previewInput} />
          <DialogFooter>
            <Button type="button" variant="outline" className="h-10" onClick={() => setPreviewOpen(false)}>
              닫기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProfileModal
        open={profileModalOpen}
        onOpenChange={setProfileModalOpen}
        onSaved={() => {
          setErrors((prev) => {
            const next = { ...prev };
            delete next.signature;
            return next;
          });
          toast({ title: '서명 등록 완료' });
        }}
      />
    </div>
  );
}
