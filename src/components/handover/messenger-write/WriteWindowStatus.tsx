'use client';

import React from 'react';
import { CheckCircle2, Loader2, Lock, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';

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

export function WriteWindowStatus({ kind, doneTitle, doneDesc, onReopen, reopenLabel = '다시 작성', errorMessage }: Props) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-3">
        {kind === 'loading' && (
          <>
            <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
            <p className="text-sm text-slate-600">인계서를 불러오는 중…</p>
          </>
        )}
        {kind === 'no-auth' && (
          <>
            <p className="text-sm text-slate-700">로그인 정보가 없습니다. 메신저 팝업의 버튼을 다시 눌러 주세요.</p>
            <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">창 닫기</Button>
          </>
        )}
        {kind === 'locked' && (
          <>
            <Lock className="w-7 h-7 text-[#C30D23] mx-auto" />
            <p className="text-sm font-bold text-slate-900">인수인계가 마감(잠김)되었습니다.</p>
            <p className="text-xs text-slate-500">수정이 필요하면 교무부장에게 문의해 주세요.</p>
            <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">창 닫기</Button>
          </>
        )}
        {kind === 'done' && (
          <>
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-slate-900">{doneTitle || '모두 마쳤습니다.'}</p>
            <p className="text-xs text-slate-500">{doneDesc || '수고하셨습니다. 메신저 재알림도 더 이상 뜨지 않습니다.'}</p>
            <div className="flex gap-2 justify-center">
              <Button onClick={closeWriteWindow} className="min-h-[44px]">창 닫기</Button>
              {onReopen && (
                <Button variant="outline" onClick={onReopen} className="min-h-[44px]">{reopenLabel}</Button>
              )}
            </div>
          </>
        )}
        {kind === 'closed' && (
          <>
            <ClipboardList className="w-7 h-7 text-primary mx-auto" />
            <p className="text-sm font-bold text-slate-900">작성 창을 닫았습니다.</p>
            <p className="text-xs text-slate-500">[임시저장]한 내용은 남아 있습니다. 이어서 하려면 [{reopenLabel}]을 누르세요.</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">창 닫기</Button>
              {onReopen && <Button onClick={onReopen} className="min-h-[44px]">{reopenLabel}</Button>}
            </div>
          </>
        )}
        {kind === 'error' && (
          <>
            <p className="text-sm font-bold text-[#C30D23]">불러오기에 실패했습니다.</p>
            <p className="text-xs text-slate-500 break-all">{errorMessage}</p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={closeWriteWindow} className="min-h-[44px]">창 닫기</Button>
              {onReopen && <Button onClick={onReopen} className="min-h-[44px]">다시 시도</Button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
