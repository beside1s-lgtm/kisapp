'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { newId } from '@/lib/inspection/inspectionRules';
import { checkReceiptTotal, parseReceiptText, receiptKey } from '@/lib/inspection/receiptParse';
import { ReceiptCard } from './ReceiptCard';
import type { ReceiptAutofillResult, ReceiptDraft } from './types';

const STATUS_LABEL: Record<string, string> = {
  'loading tesseract core': '인식 엔진 준비 중',
  'initializing tesseract': '인식 엔진 준비 중',
  'loading language traineddata': '언어 데이터 내려받는 중 (처음 한 번)',
  'initializing api': '인식 엔진 준비 중',
  'recognizing text': '글자 읽는 중',
};

/** 영수증 사진 여러 장 → 장별 인식 → 확인·수정 → 검수조서에 반영 */
export function ReceiptAutofillDialog({
  files,
  knownHashes,
  knownKeys,
  onClose,
  onApply,
}: {
  /** 비어 있으면 닫힘 */
  files: File[];
  /** 이미 반영한 영수증 (중복 첨부 경고용) */
  knownHashes: Set<string>;
  knownKeys: Set<string>;
  onClose: () => void;
  onApply: (result: ReceiptAutofillResult) => void;
}) {
  const [receipts, setReceipts] = useState<ReceiptDraft[]>([]);
  const [progress, setProgress] = useState<{ index: number; status: string; value: number } | null>(null);
  const runId = useRef(0);

  useEffect(() => {
    if (files.length === 0) return;
    const id = ++runId.current;
    let cancelled = false;
    const drafts: ReceiptDraft[] = files.map((f) => ({
      id: newId(),
      file: f,
      previewUrl: URL.createObjectURL(f),
      hash: '',
      status: 'reading',
      rawText: '',
      vendorName: '',
      date: '',
      items: [],
      total: 0,
      tax: 0,
      taxId: '',
      skip: false,
    }));
    setReceipts(drafts);

    (async () => {
      let hashes: string[] = files.map(() => '');
      let results: { text: string; ok: boolean; error?: string }[] = [];
      try {
        // 엔진 파일을 못 불러와도(네트워크·배포 직후) 멈추지 않고 '직접 입력 필요'로 넘어간다
        const { fileHash, recognizeReceipts } = await import('@/lib/inspection/receiptOcr');
        hashes = await Promise.all(files.map((f) => fileHash(f).catch(() => '')));
        results = await recognizeReceipts(files, (p) => {
          if (!cancelled && runId.current === id) setProgress({ index: p.fileIndex, status: p.status, value: p.progress });
        });
      } catch (e) {
        console.warn('[ReceiptAutofill] OCR failed', e);
        results = files.map(() => ({ text: '', ok: false, error: '인식 엔진을 불러오지 못했습니다(인터넷 연결 확인 또는 새로고침 후 다시 시도).' }));
      }
      if (cancelled || runId.current !== id) return;

      const seenHash = new Set(knownHashes);
      const seenKey = new Set(knownKeys);
      const next = drafts.map((d, i) => {
        const r = results[i] || { text: '', ok: false };
        const parsed = r.ok ? parseReceiptText(r.text) : null;
        const draft: ReceiptDraft = {
          ...d,
          hash: hashes[i],
          status: r.ok ? 'done' : 'failed',
          error: r.error,
          rawText: r.text,
          vendorName: parsed?.vendorName || '',
          date: parsed?.date || '',
          items: (parsed?.items || []).map((it) => ({ ...it, id: newId(), include: true })),
          total: parsed?.total || 0,
          tax: parsed?.tax || 0,
          taxId: parsed?.taxId || '',
          kind: parsed?.kind,
        };
        const key = parsed ? receiptKey(parsed) : '';
        if (hashes[i] && seenHash.has(hashes[i])) draft.duplicateOf = '같은 사진';
        else if (key && seenKey.has(key)) draft.duplicateOf = '같은 납품처·날짜·합계';
        if (draft.duplicateOf) draft.skip = true;
        if (hashes[i]) seenHash.add(hashes[i]);
        if (key) seenKey.add(key);
        return draft;
      });
      // 읽는 동안 [이 영수증 빼기]로 뺀 장은 다시 넣지 않는다
      setReceipts((prev) => {
        const kept = new Set(prev.map((p) => p.id));
        return next.filter((d) => kept.has(d.id));
      });
      setProgress(null);
    })();

    return () => {
      cancelled = true;
      drafts.forEach((d) => URL.revokeObjectURL(d.previewUrl));
    };
    // knownHashes/knownKeys는 열릴 때 기준으로만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

  const reading = receipts.some((r) => r.status === 'reading');
  const active = receipts.filter((r) => !r.skip);
  const itemCount = active.reduce((s, r) => s + r.items.filter((i) => i.include).length, 0);

  /** 모든 반영 영수증이 '품목 + 부가세 = 합계'로 맞으면 세율 추정 (5·8·10%만) */
  const taxRate = useMemo(() => {
    const withTax = active.filter((r) => r.tax > 0);
    if (withTax.length === 0 || withTax.length !== active.length) return undefined;
    const rates = withTax.map((r) => {
      const sum = r.items.filter((i) => i.include).reduce((s, i) => s + i.amount, 0);
      return checkReceiptTotal(r.items.filter((i) => i.include), r.total, r.tax) === 'match_with_tax' && sum > 0 ? Math.round((r.tax / sum) * 100) : -1;
    });
    const rate = rates[0];
    return [5, 8, 10].includes(rate) && rates.every((x) => x === rate) ? rate : undefined;
  }, [active]);

  const statusText = progress ? STATUS_LABEL[progress.status] || '준비 중' : '';

  return (
    <Dialog open={files.length > 0} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanText className="h-5 w-5 text-primary" /> 영수증으로 자동 작성
          </DialogTitle>
          <DialogDescription className="break-keep">
            사진 속 글자를 이 기기 안에서 읽었습니다(사진은 서버로 보내지 않음). 읽은 값은 틀릴 수 있으니 사진과 비교해 고친 뒤 반영해 주세요.
          </DialogDescription>
        </DialogHeader>

        {reading && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              {progress ? `${progress.index + 1}/${files.length}장 · ${statusText}` : '인식 엔진 불러오는 중'}
            </p>
            <Progress className="mt-2 h-2" value={Math.round(((progress?.index || 0) + (progress?.status === 'recognizing text' ? progress.value : 0)) / files.length * 100)} />
            <p className="mt-1 text-xs text-slate-600">처음 쓸 때는 언어 데이터를 내려받느라 1분 가까이 걸릴 수 있습니다.</p>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
          {receipts.map((r, i) => (
            <ReceiptCard
              key={r.id}
              no={i + 1}
              receipt={r}
              onChange={(p) => setReceipts((list) => list.map((x) => (x.id === r.id ? { ...x, ...p } : x)))}
              onRemove={() => {
                // 마지막 한 장까지 빼면 빈 창을 남기지 않고 닫는다
                if (receipts.length <= 1) onClose();
                else setReceipts((list) => list.filter((x) => x.id !== r.id));
              }}
            />
          ))}
        </div>

        <DialogFooter className="gap-2 sm:items-center">
          <p className="mr-auto text-xs text-slate-600 break-keep">
            반영: 영수증 {active.length}장 · 품목 {itemCount}개{taxRate ? ` · 세금 ${taxRate}% 적용` : ''}. 사진은 3번 영수증 칸에 첨부됩니다.
          </p>
          <Button variant="outline" className="h-11" onClick={onClose}>
            취소
          </Button>
          <Button className="h-11" disabled={reading || active.length === 0} onClick={() => onApply({ receipts: active, taxRate })}>
            {reading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            검수조서에 반영
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
