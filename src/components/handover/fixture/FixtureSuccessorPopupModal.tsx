'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { UserProfile } from '@/lib/types';
import { FixtureHandoverDocument } from '@/lib/types/fixtureHandover';
import { markFixtureSuccessorChecked } from '@/lib/services/fixtureHandoverService';
import { CheckCircle2, ExternalLink, KeyRound, Loader2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface FixtureSuccessorPopupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: FixtureHandoverDocument[];
  currentUserProfile: UserProfile;
  onAllChecked?: () => void;
}

function getRoomLabel(docItem: FixtureHandoverDocument): string {
  return docItem.type === 'CLASSROOM'
    ? `${docItem.grade}학년 ${docItem.classNum}반`
    : docItem.roomName || '특별실';
}

/**
 * 차년도 인수자에게 도착한 비품 인계서 알림 팝업.
 * 확인 시 인수자 서명(등록 서명 또는 성명 직인)이 들어가고 교무부장 확인 대기로 전달된다.
 */
export function FixtureSuccessorPopupModal({
  open,
  onOpenChange,
  documents,
  currentUserProfile,
  onAllChecked,
}: FixtureSuccessorPopupModalProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const router = useRouter();
  const [activeDocs, setActiveDocs] = useState<FixtureHandoverDocument[]>(documents);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setActiveDocs(documents);
    setCurrentIndex(0);
  }, [documents]);

  const currentDoc = activeDocs[currentIndex] || activeDocs[0];
  if (!open || !currentDoc) return null;

  const roomLabel = getRoomLabel(currentDoc);
  const filledItems = (currentDoc.items || []).filter((it) => (it.name || '').trim());

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await markFixtureSuccessorChecked(
        currentDoc.id,
        currentUserProfile.name || '',
        currentUserProfile.email || ''
      );
      toast({
        title: t('c.handover.fixture.FixtureSuccessorPopupModal.1'),
        description: t('c.handover.fixture.FixtureSuccessorPopupModal.2', { roomLabel }),
      });
      const remaining = activeDocs.filter((d) => d.id !== currentDoc.id);
      setActiveDocs(remaining);
      if (remaining.length === 0) {
        onAllChecked?.();
        onOpenChange(false);
      } else {
        setCurrentIndex(0);
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: t('c.handover.fixture.FixtureHandoverMainTab.9'),
        description: err?.message || t('admin.new_applications.acknowledge_error'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoToList = () => {
    onOpenChange(false);
    router.push('/teacher/handover?mainTab=fixture');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="bg-[#0E6EB8] text-white p-5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <Badge className="bg-[#CEA320] text-white hover:bg-[#CEA320] border-0 text-xs px-2.5 py-0.5">
              {t('c.handover.fixture.FixtureSuccessorPopupModal.3')}
            </Badge>
            {activeDocs.length > 1 && (
              <span className="text-xs font-semibold bg-white/20 px-2 py-0.5 rounded-full">
                {t('c.handover.fixture.FixtureSuccessorPopupModal.4', { v: currentIndex + 1, length: activeDocs.length })}
              </span>
            )}
          </div>
          <DialogTitle className="text-lg font-bold text-white mt-1.5">
            {t('c.handover.fixture.FixtureSuccessorPopupModal.5', { roomLabel })}
          </DialogTitle>
          <DialogDescription className="text-xs text-white/90">
            {t('c.handover.fixture.FixtureSuccessorPopupModal.6', { authorName: currentDoc.authorName, v: currentDoc.targetNextYear || currentDoc.year + 1 })}
          </DialogDescription>
          {activeDocs.length > 1 && (
            <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-white/20 overflow-x-auto">
              {activeDocs.map((d, idx) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${
                    idx === currentIndex ? 'bg-white text-[#0E6EB8] font-bold' : 'bg-white/15 text-white'
                  }`}
                >
                  {getRoomLabel(d)}
                </button>
              ))}
            </div>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          <div className="flex items-center gap-2 text-xs bg-white border border-slate-200 rounded-lg p-2.5">
            <KeyRound className="w-4 h-4 text-[#CEA320] shrink-0" />
            <span className="text-slate-600">{t('c.handover.fixture.FixtureSuccessorPopupModal.7')}</span>
            <b className="text-slate-900">{currentDoc.windowsPassword || t('none')}</b>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-2 w-10 text-center">{t('student.number')}</th>
                  <th className="p-2 text-left">{t('c.handover.fixture.FixtureItemTable.3')}</th>
                  <th className="p-2 w-14 text-center">{t('c.afterschool.teacher.CourseManagement.98')}</th>
                  <th className="p-2 text-left">{t('teacher_afterschool.th_remarks')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filledItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-3 text-center text-slate-400">
                      {t('c.handover.fixture.FixtureSuccessorPopupModal.8')}
                    </td>
                  </tr>
                ) : (
                  filledItems.map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="p-2 text-center text-slate-500">{idx + 1}</td>
                      <td className="p-2 font-semibold text-slate-800">{it.name}</td>
                      <td className="p-2 text-center">{it.quantity}</td>
                      <td className="p-2 text-slate-600">{it.note}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="p-4 border-t bg-white flex-row justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={handleGoToList} className="gap-1 text-xs">
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t('c.handover.fixture.FixtureSuccessorPopupModal.9')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            disabled={submitting}
            className="gap-1 text-xs font-bold bg-[#0E6EB8] hover:bg-[#1f5e94] text-white"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{t('c.handover.fixture.FixtureSuccessorPopupModal.10')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
