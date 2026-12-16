'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Loader2 } from 'lucide-react';
import type { FormValues } from '@/app/parents/apply/page';
import { useTranslation } from '@/hooks/use-translation';

export function ConfirmSubmitModal({
  showConfirmModal,
  setShowConfirmModal,
  pendingData,
  isSubmitting,
  confirmSubmit,
}: {
  showConfirmModal: boolean;
  setShowConfirmModal: (open: boolean) => void;
  pendingData: FormValues | null;
  isSubmitting: boolean;
  confirmSubmit: (skipPinCheck?: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
      <DialogContent className="w-[92%] sm:max-w-md rounded-2xl p-5 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg font-bold">{t('c.parents_apply.ConfirmSubmitModal.1')}</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-slate-600 pt-1">
            {t('c.parents_apply.ConfirmSubmitModal.2')}
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
          {pendingData?.type === 'absence' && (
            <div>
              <span className="font-bold text-slate-800">{t('c.parents_apply.ConfirmSubmitModal.3')}</span> {pendingData.studentName} ({pendingData.absencePeriod?.startDate} ~ {pendingData.absencePeriod?.endDate})
            </div>
          )}
          {pendingData?.type === 'field-trip' && (
            <div>
              <span className="font-bold text-slate-800">{t('c.parents_apply.ConfirmSubmitModal.4')}</span> {pendingData.studentName} ({pendingData.tripPeriod?.startDate} ~ {pendingData.tripPeriod?.endDate})
            </div>
          )}
          {pendingData?.type === 'field-trip-report' && (
            <div>
              <span className="font-bold text-slate-800">{t('c.parents_apply.ConfirmSubmitModal.5')}</span> {pendingData.studentName} ({pendingData.reportTitle})
            </div>
          )}
        </div>
        <DialogFooter className="flex flex-row justify-end gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowConfirmModal(false)}
            disabled={isSubmitting}
            className="h-10 px-4"
          >
            {t('cancel')}
          </Button>
          <Button
            size="sm"
            onClick={() => confirmSubmit(true)}
            disabled={isSubmitting}
            className="h-10 px-4 bg-primary text-primary-foreground font-bold"
          >
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : t('c.parents_apply.ConfirmSubmitModal.6')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
