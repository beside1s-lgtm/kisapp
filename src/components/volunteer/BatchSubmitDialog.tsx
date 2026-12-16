'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Loader2, Send, CheckSquare } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

export function BatchSubmitDialog({
  isBatchModalOpen,
  setIsBatchModalOpen,
  selectedDocIds,
  profile,
  batchTitle,
  setBatchTitle,
  batchContent,
  setBatchContent,
  handleSubmitBatch,
  isSubmittingBatch,
}: {
  isBatchModalOpen: boolean;
  setIsBatchModalOpen: (open: boolean) => void;
  selectedDocIds: string[];
  profile: any;
  batchTitle: string;
  setBatchTitle: (val: string) => void;
  batchContent: string;
  setBatchContent: (val: string) => void;
  handleSubmitBatch: () => void;
  isSubmittingBatch: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={isBatchModalOpen} onOpenChange={setIsBatchModalOpen}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-primary" />
            {t('c.volunteer.BatchSubmitDialog.1')}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t('c.volunteer.BatchSubmitDialog.2', { length: selectedDocIds.length })}
          </DialogDescription>
        </DialogHeader>

        {/* 결재선 안내 */}
        <div className="bg-muted/40 p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-bold text-slate-700">{t('c.volunteer.BatchSubmitDialog.3')}</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-200 text-xs">
              {t('c.volunteer.BatchSubmitDialog.4')}{' '} {profile?.name || t('c.volunteer.BatchSubmitDialog.5')}
            </Badge>
            <span className="text-muted-foreground">→</span>
            <Badge variant="outline" className="bg-indigo-50 text-indigo-800 border-indigo-200 text-xs">
              {t('c.volunteer.BatchSubmitDialog.6')}
            </Badge>
            <span className="text-muted-foreground">→</span>
            <Badge variant="outline" className="bg-purple-50 text-purple-800 border-purple-200 text-xs">
              {t('c.volunteer.BatchSubmitDialog.7')}
            </Badge>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <Label className="text-xs font-bold">{t('c.volunteer.BatchSubmitDialog.8')}</Label>
            <Input
              value={batchTitle}
              onChange={e => setBatchTitle(e.target.value)}
              placeholder={t('c.volunteer.BatchSubmitDialog.9')}
              className="h-9 text-xs mt-1 font-bold"
            />
          </div>

          <div>
            <Label className="text-xs font-bold">{t('c.volunteer.BatchSubmitDialog.10')}</Label>
            <Textarea
              value={batchContent}
              onChange={e => setBatchContent(e.target.value)}
              rows={10}
              className="text-xs mt-1 font-mono leading-relaxed"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              {t('c.volunteer.BatchSubmitDialog.11')}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsBatchModalOpen(false)}
            disabled={isSubmittingBatch}
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            className="font-bold bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={handleSubmitBatch}
            disabled={isSubmittingBatch}
          >
            {isSubmittingBatch ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
            {t('c.volunteer.BatchSubmitDialog.12', { length: selectedDocIds.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
