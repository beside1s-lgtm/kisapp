'use client';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { format } from 'date-fns';
import type { ApprovalDoc } from '@/lib/types';
import { useTranslation } from '@/hooks/use-translation';

export function RejectDialog({
  rejectModalDoc,
  setRejectModalDoc,
  rejectReason,
  setRejectReason,
  handleRejectSubmission,
}: {
  rejectModalDoc: ApprovalDoc | null;
  setRejectModalDoc: (doc: ApprovalDoc | null) => void;
  rejectReason: string;
  setRejectReason: (val: string) => void;
  handleRejectSubmission: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={!!rejectModalDoc} onOpenChange={open => !open && setRejectModalDoc(null)}>
      <DialogContent className="max-w-md p-4 sm:p-6 space-y-3">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-red-600 flex items-center gap-2">
            {t('c.volunteer.RejectDialog.1')}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t('c.volunteer.RejectDialog.2')}
          </DialogDescription>
        </DialogHeader>

        {rejectModalDoc && (
          <div className="bg-muted/30 p-3 rounded-lg border text-xs space-y-1">
            <div><b>{t('c.volunteer.RejectDialog.3')}</b> {rejectModalDoc.title}</div>
            <div><b>{t('c.volunteer.RejectDialog.4')}</b> {rejectModalDoc.requesterName} ({rejectModalDoc.requesterEmail})</div>
            <div><b>{t('c.volunteer.RejectDialog.5')}</b> {rejectModalDoc.createdAt ? format(new Date(rejectModalDoc.createdAt), 'yyyy-MM-dd') : '-'}</div>
          </div>
        )}

        <div>
          <Label className="text-xs font-bold">{t('c.document_view.80')}</Label>
          <Textarea
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            placeholder={t('c.volunteer.RejectDialog.6')}
            rows={3}
            className="text-xs mt-1"
            autoFocus
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRejectModalDoc(null)}
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className="font-bold"
            onClick={handleRejectSubmission}
          >
            {t('c.afterschool.teacher.AdminControlRoom.149')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
