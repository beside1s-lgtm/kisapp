'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import type { HomeroomHomework } from '@/lib/types/homeroomClass';
import { useTranslation } from '@/hooks/use-translation';

export function EditHomeworkDialog({
  editingHw,
  setEditingHw,
  editHwTitle,
  setEditHwTitle,
  handleSaveEditHw,
}: {
  editingHw: HomeroomHomework | null;
  setEditingHw: (hw: HomeroomHomework | null) => void;
  editHwTitle: string;
  setEditHwTitle: (val: string) => void;
  handleSaveEditHw: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={!!editingHw} onOpenChange={(open) => !open && setEditingHw(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">{t('c.teacher.homeroom.class_management.EditHomeworkDialog.1')}</DialogTitle>
        </DialogHeader>
        <div className="py-2">
          <Input
            value={editHwTitle}
            onChange={(e) => setEditHwTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveEditHw();
            }}
            className="text-xs"
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => setEditingHw(null)}>
            {t('cancel')}
          </Button>
          <Button size="sm" onClick={handleSaveEditHw} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {t('c.document_form.110')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
