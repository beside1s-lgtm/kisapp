'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowRight, Eye, Loader2, PenLine, Printer, Save, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProfileModal } from '@/components/profile-modal';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile } from '@/lib/types';
import type { InspectionData } from '@/lib/types/inspection';
import {
  computeInvoice,
  emptyItem,
  emptyPayment,
  emptyVendor,
  MAX_INSPECTION_PHOTOS,
  MAX_RECEIPT_PHOTOS,
  validateInspection,
  type InspectionErrors,
  PHOTO_LIMIT_HINT,
  syncPaymentAmounts,
} from '@/lib/inspection/inspectionRules';
import { deleteInspectionDraft, saveInspectionDraft } from '@/lib/inspection/inspectionDrafts';
import { printInspection } from '@/lib/inspection/inspectionPrint';
import {
  getInspectionPayees,
  samePayee,
  saveInspectionPayees,
  submitInspection,
  uploadInspectionImage,
  type InspectionPayee,
} from '@/lib/services/inspectionService';
import { InspectionBasicSection } from './InspectionBasicSection';
import { InspectionItemsSection } from './InspectionItemsSection';
import { InspectionReceiptSection } from './InspectionReceiptSection';
import { InspectionSheets } from './InspectionSheets';
import { FieldError } from './InspectionFieldBits';
import { ReceiptAutofill } from './receipt-autofill/ReceiptAutofill';
import { useTranslation } from '@/hooks/use-translation';
import i18n from '@/lib/i18n';

export function createEmptyInspection(holder: string, witness?: { email: string; name: string } | null): InspectionData {
  const today = format(new Date(), 'yyyy-MM-dd');
  return {
    projectName: '',
    vendors: [emptyVendor(today)],
    inspectionDate: today,
    inspectorPosition: i18n.t('ui.role.교사'),
    items: [emptyItem()],
    totalAmount: 0,
    photos: [],
    receiptMode: 'photo',
    receiptPhotos: [],
    payments: [emptyPayment(holder, 0)],
    witnessName: witness?.name || '',
    witnessEmail: witness?.email || '',
    witnessPosition: i18n.t('ui.role.교감'),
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
  draftId: initialDraftId = null,
  defaultHolder,
  onSubmitted,
  onDraftsChanged,
}: {
  profile: UserProfile;
  witness: { email: string; name: string } | null;
  /** 반려·복사 재작성 시 불러온 내용 */
  initialData: InspectionData | null;
  /** 내 검수조서에서 [이어 쓰기]로 연 임시 저장본 id (저장 시 덮어쓰기, 상신 시 삭제) */
  draftId?: string | null;
  defaultHolder: string;
  /** 상신 완료 — 만든 결재 문서 id·문서번호·내용 (한글학교 예산 등 연동 화면에서 연결용) */
  onSubmitted: (result: { docId: string; docNo?: string; data: InspectionData }) => void;
  onDraftsChanged: () => void;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [data, setData] = useState<InspectionData>(() => initialData || createEmptyInspection(defaultHolder, witness));
  const [errors, setErrors] = useState<InspectionErrors>({});
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(initialDraftId);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  // 자주 쓰는 입금자 (users/{email}.inspectionPayees)
  const myEmail = (profile.email || '').toLowerCase();
  const [payees, setPayees] = useState<InspectionPayee[]>([]);
  useEffect(() => {
    getInspectionPayees(myEmail).then(setPayees).catch(() => setPayees([]));
  }, [myEmail]);

  const togglePayee = async (payee: InspectionPayee, save: boolean) => {
    const prev = payees;
    const next = save ? [payee, ...prev.filter((x) => !samePayee(x, payee))] : prev.filter((x) => !samePayee(x, payee));
    setPayees(next);
    try {
      await saveInspectionPayees(myEmail, next);
      toast({ title: save ? t('c.teacher.inspection.InspectionForm.1') : t('c.teacher.inspection.InspectionForm.2') });
    } catch {
      setPayees(prev);
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.3'), description: t('p.teacher.inspection.9') });
    }
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      const res = await saveInspectionDraft(myEmail, profile.uid, data, draftId);
      setDraftId(res.id);
      setDraftSavedAt(new Date().toISOString());
      onDraftsChanged();
      if (res.where === 'server') {
        toast({ title: t('c.teacher.inspection.InspectionForm.4'), description: t('c.teacher.inspection.InspectionForm.5') });
      } else {
        toast({ title: t('c.teacher.inspection.InspectionForm.6'), description: t('c.teacher.inspection.InspectionForm.7') });
      }
    } catch {
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.8'), description: t('p.teacher.inspection.9') });
    } finally {
      setSavingDraft(false);
    }
  };

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setErrors({});
    }
  }, [initialData]);

  // 영수증 사용액 합계 = 검수 최종 금액(세금 포함) — 항상 자동으로 맞춘다
  const grand = computeInvoice(data).grand;
  useEffect(() => {
    setData((d) => {
      const synced = syncPaymentAmounts(d.payments, grand);
      return synced === d.payments ? d : { ...d, payments: synced };
    });
  }, [grand, data.payments]);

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
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.9', { max }) });
      return;
    }
    const picked = files.slice(0, room);
    if (files.length > room) toast({ title: t('c.teacher.inspection.InspectionForm.10', { max }) });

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
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.11'), description: e?.message || t('p.teacher.inspection.9') });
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
      toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.12'), description: found[firstKey] });
      return;
    }
    if (!witness) return;
    setSubmitting(true);
    try {
      const res = await submitInspection({ data, profile, witness });
      if (!res.success) throw new Error(res.error || t('c.teacher.inspection.InspectionForm.13'));
      const submitted = { docId: String((res as { docId?: string }).docId || ''), docNo: (res as { docNo?: string }).docNo, data };
      toast({ title: t('c.document_form.111'), description: t('c.teacher.inspection.InspectionForm.14', { name: witness.name }) });
      setData(createEmptyInspection(defaultHolder, witness));
      if (draftId) await deleteInspectionDraft(myEmail, profile.uid, draftId).catch(() => {});
      setDraftId(null);
      setDraftSavedAt(null);
      onDraftsChanged();
      setValidateLive(false);
      setErrors({});
      onSubmitted(submitted);
    } catch (e: any) {
      toast({ variant: 'destructive', title: t('p.teacher.duty.57'), description: e?.message || t('p.teacher.inspection.9') });
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || !!uploadingItemId || receiptUploading;

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="space-y-8 p-4 sm:p-6">
          <ReceiptAutofill
            receiptCount={data.receiptPhotos.length}
            disabled={busy}
            onApplyData={(updater) => setData(updater)}
            onUploadReceipts={(files) => uploadFiles(files, 'receipt')}
          />
          <div>
            <SectionTitle no={1} title={t('c.teacher.inspection.InspectionForm.15')} />
            <InspectionBasicSection data={data} errors={errors} onChange={patch} />
          </div>
          <div>
            <SectionTitle no={2} title={t('c.teacher.inspection.InspectionForm.16')} />
            <p className="-mt-1 mb-3 text-xs font-semibold text-[#B01E23]">
              {t('c.teacher.inspection.InspectionForm.17')}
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
            <SectionTitle no={3} title={t('c.teacher.inspection.InspectionForm.18')} />
            <InspectionReceiptSection
              data={data}
              errors={errors}
              uploading={receiptUploading}
              defaultHolder={defaultHolder}
              onChange={patch}
              onAddReceipts={(files) => uploadFiles(files, 'receipt')}
              payees={payees}
              onTogglePayee={togglePayee}
            />
          </div>
        </CardContent>
      </Card>

      {/* 결재선: 검수자(본인) → 입회자(교감) */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="space-y-2 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">{t('c.teacher.inspection.InspectionForm.19')}</span>
            <span className="font-bold">{profile.name}</span>
            {profile.signature ? (
              <span className="text-xs font-semibold text-emerald-700">{t('c.teacher.inspection.InspectionForm.20')}</span>
            ) : (
              <Button id="insp-signature" type="button" size="sm" variant="outline" className="h-9 gap-1 border-destructive text-destructive" onClick={() => setProfileModalOpen(true)}>
                <PenLine className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionForm.21')}
              </Button>
            )}
            <ArrowRight className="h-4 w-4 text-slate-400" />
            <span className="rounded-md bg-slate-100 px-2 py-1 font-bold text-slate-700">{t('c.teacher.inspection.InspectionForm.22')}</span>
            <span id="insp-witness" tabIndex={-1} className="font-bold">
              {witness ? t('c.teacher.inspection.InspectionForm.23', { name: witness.name }) : t('c.teacher.inspection.InspectionForm.24')}
            </span>
          </div>
          <FieldError message={errors.signature || errors.witness} />
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {draftSavedAt && (
          <span className="text-center text-xs text-slate-500 sm:mr-1">{t('c.teacher.inspection.InspectionForm.25', { v: format(new Date(draftSavedAt), 'HH:mm') })}</span>
        )}
        <Button type="button" variant="outline" className="h-11 gap-1.5 font-bold" onClick={handleSaveDraft} disabled={busy || savingDraft}>
          {savingDraft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {savingDraft ? t('c.teacher.inspection.InspectionForm.26') : t('c.teacher.inspection.InspectionForm.27')}
        </Button>
        <Button type="button" variant="outline" className="h-11 gap-1.5 font-bold" onClick={() => setPreviewOpen(true)} disabled={busy}>
          <Eye className="h-4 w-4" /> {' '}{t('c.document_view.EvidenceAttachmentSection.16')}
        </Button>
        <Button type="button" className="h-11 gap-1.5 px-6 font-bold" onClick={handleSubmit} disabled={busy}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {submitting ? t('c.teacher.inspection.InspectionForm.28') : t('c.teacher.inspection.InspectionForm.29')}
        </Button>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[92vh] max-w-[calc(210mm+3rem)] overflow-y-auto overscroll-contain p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{t('c.teacher.inspection.InspectionForm.30')}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-600">{t('c.teacher.inspection.InspectionForm.31')}</p>
          <InspectionSheets input={previewInput} />
          <DialogFooter className="gap-2">
            <Button
              type="button"
              className="h-10 gap-1.5 font-bold"
              onClick={() => {
                if (!printInspection(previewInput)) {
                  toast({ variant: 'destructive', title: t('c.teacher.inspection.InspectionForm.32'), description: t('c.teacher.inspection.InspectionForm.33') });
                }
              }}
            >
              <Printer className="h-4 w-4" /> {' '}{t('c.document_view.56')}
            </Button>
            <Button type="button" variant="outline" className="h-10" onClick={() => setPreviewOpen(false)}>
              {t('close')}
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
          toast({ title: t('c.document_view.99') });
        }}
      />
    </div>
  );
}
