'use client';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import type { MasterStudent } from '@/lib/types/masterStudent';
import { useTranslation } from '@/hooks/use-translation';

export function BehaviorInputDialog({
  isBehaviorModalOpen,
  setIsBehaviorModalOpen,
  selectedStudentForBehavior,
  todayDisplay,
  behaviorInput,
  setBehaviorInput,
  handleSaveBehavior,
}: {
  isBehaviorModalOpen: boolean;
  setIsBehaviorModalOpen: (open: boolean) => void;
  selectedStudentForBehavior: MasterStudent | null;
  todayDisplay: string;
  behaviorInput: string;
  setBehaviorInput: (val: string) => void;
  handleSaveBehavior: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={isBehaviorModalOpen} onOpenChange={setIsBehaviorModalOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            {t('c.teacher.homeroom.class_management.BehaviorInputDialog.1', { name: selectedStudentForBehavior?.name })}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('c.teacher.homeroom.class_management.BehaviorInputDialog.2', { todayDisplay })}
          </DialogDescription>
        </DialogHeader>
        <div className="py-2">
          <Textarea
            value={behaviorInput}
            onChange={(e) => setBehaviorInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === 'Enter') handleSaveBehavior();
            }}
            placeholder={t('c.teacher.homeroom.class_management.BehaviorInputDialog.3')}
            rows={4}
            className="text-xs leading-relaxed"
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => setIsBehaviorModalOpen(false)}>
            {t('cancel')}
          </Button>
          <Button
            size="sm"
            onClick={handleSaveBehavior}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
          >
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
