'use client';

import React from 'react';
import { CheckCircle2, Loader2, Lock, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/hooks/use-translation';

/**
 * KIS 메신저 작성 전용 창(/handover-write) 공용 상태 화면
 * 불러오는 중 / 마감(잠김) / 완료 / 닫음 / 오류 / 로그인 없음
 */
export type WriteWindowStatusKind = 'loading' | 'locked' | 'done' | 'closed' | 'error' | 'no-auth';

export function closeWriteWindow() {
  window.close();
}

interface Props {
  kind: WriteWindowStatusKind;
  /** done 화면 문구 */
  doneTitle?: string;
  doneDesc?: string;
  /** closed 화면에서 [다시 작성]/[다시 열기] */
  onReopen?: () => void;
  reopenLabel?: string;
  errorMessage?: string;
}

export function WriteWindowStatus({ kind, doneTitle, doneDesc, onReopen, reopenLabel: reopenLabelProp, errorMessage }: Props) {
  const { t } = useTranslation();
  const reopenLabel = reopenLabelProp ?? t('c.handover.messenger_write.WriteWindowStatus.1');
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-3">
        {kind === 'loading' && (
          <>
            <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
            <p className="text-sm text-slate-600">{t('c.handover.messenger_write.WriteWindowStatus.2')}</p>
          </>
        )}
        {kind === 'no-auth' && (
          <>
            <p className="text-sm text-slate-700">{t('c.handover.messenger_write.WriteWindowStatus.3')}</p>
            <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.4')}</Button>
          </>
        )}
        {kind === 'locked' && (
          <>
            <Lock className="w-7 h-7 text-[#C30D23] mx-auto" />
            <p className="text-sm font-bold text-slate-900">{t('c.handover.messenger_write.WriteWindowStatus.5')}</p>
            <p className="text-xs text-slate-500">{t('c.handover.messenger_write.WriteWindowStatus.6')}</p>
            <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.4')}</Button>
          </>
        )}
        {kind === 'done' && (
          <>
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-slate-900">{doneTitle || t('c.handover.messenger_write.WriteWindowStatus.7')}</p>
            <p className="text-xs text-slate-500">{doneDesc || t('c.handover.messenger_write.WriteWindowStatus.8')}</p>
            <div className="flex gap-2 justify-center">
              <Button onClick={closeWriteWindow} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.4')}</Button>
              {onReopen && (
                <Button variant="outline" onClick={onReopen} className="min-h-[44px]">{reopenLabel}</Button>
              )}
            </div>
          </>
        )}
        {kind === 'closed' && (
          <>
            <ClipboardList className="w-7 h-7 text-primary mx-auto" />
            <p className="text-sm font-bold text-slate-900">{t('c.handover.messenger_write.WriteWindowStatus.9')}</p>
            <p className="text-xs text-slate-500">{t('c.handover.messenger_write.WriteWindowStatus.10', { reopenLabel })}</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.4')}</Button>
              {onReopen && <Button onClick={onReopen} className="min-h-[44px]">{reopenLabel}</Button>}
            </div>
          </>
        )}
        {kind === 'error' && (
          <>
            <p className="text-sm font-bold text-[#C30D23]">{t('c.handover.messenger_write.WriteWindowStatus.11')}</p>
            <p className="text-xs text-slate-500 break-all">{errorMessage}</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.4')}</Button>
              {onReopen && <Button onClick={onReopen} className="min-h-[44px]">{t('c.handover.messenger_write.WriteWindowStatus.12')}</Button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
