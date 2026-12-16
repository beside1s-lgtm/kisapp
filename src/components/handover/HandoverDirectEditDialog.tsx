'use client';

import React, { useEffect, useState } from 'react';
import { HandoverDocument, HandoverItem } from '@/lib/types/handover';
import { UserProfile } from '@/lib/types';
import {
  compareHandoverItemsAsc,
  updateHandoverByReviewer,
} from '@/lib/services/handoverService';
import {
  HANDOVER_MANUAL_TIMING_OPTIONS,
  HANDOVER_MANUAL_MONTH_OPTIONS,
  resolveManualHandoverTiming,
  applyEditedTimelineItem,
} from '@/lib/handover/systemDutyBlueprints';
import { HandoverTimelineItemCard } from './HandoverTimelineItemCard';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Pencil, Plus, Save } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface HandoverDirectEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: HandoverDocument | null;
  currentUserProfile: UserProfile;
  reviewerRoleLabel?: string;
  onSaved?: (updatedDoc: HandoverDocument) => void;
}

const PERIOD_OPTIONS: string[] = [...HANDOVER_MANUAL_TIMING_OPTIONS];
const MONTH_OPTIONS: string[] = [...HANDOVER_MANUAL_MONTH_OPTIONS];

export function HandoverDirectEditDialog({
  open,
  onOpenChange,
  document,
  currentUserProfile,
  reviewerRoleLabel = '교감',
  onSaved,
}: HandoverDirectEditDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [primaryDuty, setPrimaryDuty] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [generalGuide, setGeneralGuide] = useState('');
  const [items, setItems] = useState<HandoverItem[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // 항목 직접 추가 폼
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPeriod, setNewPeriod] = useState<string>(PERIOD_OPTIONS[0]);
  const [newMonth, setNewMonth] = useState<string>(MONTH_OPTIONS[0]);
  const [newSummary, setNewSummary] = useState('');

  useEffect(() => {
    if (open && document) {
      setPrimaryDuty(document.primaryDuty || '');
      setFolderUrl(document.folderUrl || '');
      setContactInfo(document.contactInfo || '');
      setGeneralGuide(document.generalGuide || '');
      setItems([...(document.items || [])].sort(compareHandoverItemsAsc));
      setEditingItemId(null);
      setShowAddForm(false);
      setNewTitle('');
      setNewSummary('');
    }
  }, [open, document]);

  const handleSaveItemEdit = (
    itemId: string,
    patch: { period: string; documentTitle: string; summary: string }
  ) => {
    setItems((prev) =>
      applyEditedTimelineItem(prev, itemId, patch).sort(compareHandoverItemsAsc)
    );
    setEditingItemId(null);
  };

  const handleRemoveItem = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    if (editingItemId === itemId) setEditingItemId(null);
  };

  const handleAddItem = () => {
    if (!newTitle.trim()) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverDirectEditDialog.1') });
      return;
    }
    // 추진 시기(학기 시작 전·1학기 중·…·월별)를 타임라인 그룹과 표시 라벨로 변환 (추진 일자는 지정하지 않음)
    const meta = resolveManualHandoverTiming(newPeriod, newMonth);
    const newItem: HandoverItem = {
      id: `vp_edit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sourceType: 'manual',
      period: meta.period,
      scheduleLabel: meta.scheduleLabel,
      category: primaryDuty || document?.primaryDuty || '일반업무',
      documentTitle: newTitle.trim(),
      date: '',
      summary: newSummary.trim(),
      timingKind: meta.timingKind,
      sortOrder: meta.sortOrder,
      userEdited: true,
    };
    setItems((prev) => [...prev, newItem].sort(compareHandoverItemsAsc));
    setNewTitle('');
    setNewSummary('');
    setShowAddForm(false);
  };

  const handleSaveAll = async () => {
    if (!document) return;
    if (!primaryDuty.trim()) {
      toast({ variant: 'destructive', description: t('c.handover.HandoverDirectEditDialog.3') });
      return;
    }
    setIsSaving(true);
    try {
      const updated = await updateHandoverByReviewer(
        document.id,
        {
          primaryDuty: primaryDuty.trim(),
          folderUrl: folderUrl.trim(),
          contactInfo: contactInfo.trim(),
          generalGuide: generalGuide.trim(),
          items,
        },
        currentUserProfile,
        reviewerRoleLabel
      );
      toast({
        title: t('c.handover.HandoverDirectEditDialog.4'),
        description: t('c.handover.HandoverDirectEditDialog.5', { authorName: updated.authorName, primaryDuty: updated.primaryDuty }),
      });
      onSaved?.(updated);
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.HandoverDirectEditDialog.6'),
        description: err?.message || t('c.handover.HandoverDirectEditDialog.7'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto p-5 bg-white border border-purple-200 rounded-2xl shadow-2xl">
        <DialogHeader className="space-y-1.5 pb-3 border-b">
          <div className="flex items-center gap-2">
            <Badge className="bg-purple-700 hover:bg-purple-700 text-white font-bold text-xs gap-1">
              <Pencil className="w-3 h-3" />
              <span>{t('c.handover.HandoverDirectEditDialog.8', { reviewerRoleLabel })}</span>
            </Badge>
            <span className="text-xs text-slate-500">
              {t('c.handover.HandoverDirectEditDialog.9')}{' '} <b className="text-slate-800">{document?.authorName}</b> ({document?.authorDepartment || t('c.handover.HandoverDirectEditDialog.10')})
            </span>
          </div>
          <DialogTitle className="text-base font-black text-slate-900">
            {t('c.handover.HandoverDirectEditDialog.11')}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {t('c.handover.HandoverDirectEditDialog.12')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverAdminView.44')}</Label>
              <Input
                value={primaryDuty}
                onChange={(e) => setPrimaryDuty(e.target.value)}
                className="h-8 text-xs font-bold bg-white border-slate-300"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.13')}</Label>
              <Input
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.14')}</Label>
            <Input
              value={folderUrl}
              onChange={(e) => setFolderUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="h-8 text-xs bg-white border-slate-300"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.15')}</Label>
            <Textarea
              value={generalGuide}
              onChange={(e) => setGeneralGuide(e.target.value)}
              rows={4}
              className="text-xs bg-white border-slate-300 leading-relaxed"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-extrabold text-slate-800">
                {t('c.handover.HandoverDirectEditDialog.16', { length: items.length })}
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="h-7 text-[11px] font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50 gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>{showAddForm ? t('c.handover.HandoverDirectEditDialog.17') : t('c.handover.HandoverDirectEditDialog.18')}</span>
              </Button>
            </div>

            {showAddForm && (
              <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.19')}</Label>
                    <Input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder={t('c.handover.HandoverDirectEditDialog.20')}
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.21')}</Label>
                    <Select value={newPeriod} onValueChange={setNewPeriod}>
                      <SelectTrigger className="h-8 text-xs bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PERIOD_OPTIONS.map((p) => (
                          <SelectItem key={p} value={p}>
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {newPeriod === '월별' && (
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.22')}</Label>
                      <Select value={newMonth} onValueChange={setNewMonth}>
                        <SelectTrigger className="h-8 text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MONTH_OPTIONS.map((m) => (
                            <SelectItem key={m} value={m}>
                              {m}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className={newPeriod === '월별' ? 'sm:col-span-2 space-y-1' : 'sm:col-span-3 space-y-1'}>
                    <Label className="text-[11px] font-bold text-slate-700">{t('c.handover.HandoverDirectEditDialog.23')}</Label>
                    <Input
                      value={newSummary}
                      onChange={(e) => setNewSummary(e.target.value)}
                      placeholder={t('c.handover.HandoverDirectEditDialog.24')}
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddItem}
                    className="h-7 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t('c.handover.HandoverDirectEditDialog.25')}</span>
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                  {t('c.handover.HandoverDirectEditDialog.26')}
                </div>
              ) : (
                items.map((item) => (
                  <HandoverTimelineItemCard
                    key={item.id}
                    item={item}
                    compact={true}
                    showPeriodBadgeInMeta={true}
                    isEditing={editingItemId === item.id}
                    onStartEdit={(it) => setEditingItemId(it.id)}
                    onCancelEdit={() => setEditingItemId(null)}
                    onSaveEdit={handleSaveItemEdit}
                    onRemove={handleRemoveItem}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
            className="h-8 text-xs"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveAll}
            disabled={isSaving}
            className="h-8 text-xs font-bold bg-purple-700 hover:bg-purple-800 text-white gap-1.5"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{t('c.handover.HandoverDirectEditDialog.27')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
