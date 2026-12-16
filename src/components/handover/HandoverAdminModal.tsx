'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { HandoverAdminView } from './HandoverAdminView';
import { UserProfile } from '@/lib/types';
import { CURRENT_SCHOOL_YEAR } from '@/lib/services/handoverService';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface HandoverAdminModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserProfile: UserProfile;
  year?: number;
}

export function HandoverAdminModal({
  open,
  onOpenChange,
  currentUserProfile,
  year = CURRENT_SCHOOL_YEAR,
}: HandoverAdminModalProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto p-6 bg-white border border-slate-200 rounded-2xl shadow-2xl">
        <DialogHeader className="space-y-1 text-left border-b pb-3">
          <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            {t('c.handover.HandoverAdminModal.1')}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('c.handover.HandoverAdminModal.2', { year })}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          <HandoverAdminView
            currentUserProfile={currentUserProfile}
            year={year}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
