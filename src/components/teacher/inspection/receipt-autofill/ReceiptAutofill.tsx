'use client';

import React, { useRef, useState } from 'react';
import { ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { InspectionData, InspectionItem, InspectionVendor } from '@/lib/types/inspection';
import { itemAmount, MAX_RECEIPT_PHOTOS, newId } from '@/lib/inspection/inspectionRules';
import { receiptKey } from '@/lib/inspection/receiptParse';
import { ReceiptAutofillDialog } from './ReceiptAutofillDialog';
import type { ReceiptAutofillResult } from './types';

const isBlankItem = (i: InspectionItem) => !i.name.trim() && !(Number(i.unitPrice) || 0) && !(Number(i.amount) || 0);

/** 영수증 인식 결과를 검수조서에 합친다: 납품처(이름 기준 중복 없이)·품목(뒤에 이어 붙임)·세율 */
export function mergeReceipts(d: InspectionData, result: ReceiptAutofillResult): InspectionData {
  const vendors: InspectionVendor[] = d.vendors.filter((v) => v.name.trim());
  // 비어 있는 납품처 칸(처음 화면의 빈 줄)은 첫 영수증으로 채운다
  let blankVendor: InspectionVendor | null = d.vendors.find((v) => !v.name.trim()) || null;
  result.receipts.forEach((r) => {
    const name = r.vendorName.trim();
    if (!name) return;
    if (vendors.some((v) => v.name.trim() === name && (!r.date || v.deliveryDate === r.date))) return;
    if (blankVendor) {
      vendors.push({ ...blankVendor, name, deliveryDate: r.date || blankVendor.deliveryDate });
      blankVendor = null;
    } else {
      vendors.push({ id: newId(), name, deliveryDate: r.date || d.inspectionDate });
    }
  });

  const newItems: InspectionItem[] = result.receipts.flatMap((r) =>
    r.items
      .filter((i) => i.include && i.name.trim())
      .map((i) => {
        const qty = i.qty > 0 ? i.qty : 1;
        const unitPrice = i.unitPrice > 0 ? i.unitPrice : Math.round(i.amount / qty);
        return { id: newId(), name: i.name.trim(), model: '', unit: '개', contractQty: qty, inspectedQty: qty, unitPrice, amount: itemAmount(unitPrice, qty) };
      })
  );
  const kept = d.items.filter((i) => !isBlankItem(i));
  const items = [...kept, ...newItems];

  return {
    ...d,
    vendors: vendors.length ? vendors : d.vendors,
    items: items.length ? items : d.items,
    receiptMode: 'photo',
    ...(result.taxRate && !d.taxEnabled ? { taxEnabled: true, taxRate: result.taxRate } : {}),
  };
}

/** 검수조서 상단: [영수증 사진으로 자동 작성] → 인식 미리보기 → 반영 + 영수증 사진 첨부 */
export function ReceiptAutofill({
  receiptCount,
  disabled,
  onApplyData,
  onUploadReceipts,
}: {
  receiptCount: number;
  disabled?: boolean;
  onApplyData: (updater: (d: InspectionData) => InspectionData) => void;
  onUploadReceipts: (files: File[]) => void;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const knownHashes = useRef(new Set<string>());
  const knownKeys = useRef(new Set<string>());

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (picked.length === 0) {
      toast({ variant: 'destructive', title: '사진 파일만 읽을 수 있습니다', description: 'JPG·PNG 영수증 사진을 골라 주세요.' });
      return;
    }
    const room = MAX_RECEIPT_PHOTOS - receiptCount;
    if (room <= 0) {
      toast({ variant: 'destructive', title: `영수증 사진은 ${MAX_RECEIPT_PHOTOS}장까지 첨부할 수 있습니다`, description: '3번 영수증 칸에서 사진을 지운 뒤 다시 해 주세요.' });
      return;
    }
    if (picked.length > room) toast({ title: `앞의 ${room}장만 읽습니다`, description: `영수증 사진은 ${MAX_RECEIPT_PHOTOS}장까지 첨부할 수 있습니다.` });
    setFiles(picked.slice(0, room));
  };

  const handleApply = (result: ReceiptAutofillResult) => {
    onApplyData((d) => mergeReceipts(d, result));
    result.receipts.forEach((r) => {
      if (r.hash) knownHashes.current.add(r.hash);
      const key = receiptKey(r);
      if (key) knownKeys.current.add(key);
    });
    onUploadReceipts(result.receipts.map((r) => r.file));
    const itemCount = result.receipts.reduce((s, r) => s + r.items.filter((i) => i.include && i.name.trim()).length, 0);
    const manual = result.receipts.filter((r) => r.status === 'failed' || r.items.length === 0).length;
    toast({
      title: `영수증 ${result.receipts.length}장에서 품목 ${itemCount}개를 채웠습니다.`,
      description: manual ? `${manual}장은 읽지 못해 사진만 첨부했습니다. 품목을 직접 입력해 주세요.` : '사업명·모델명·단위와 금액을 한 번 더 확인해 주세요.',
    });
    setFiles([]);
  };

  return (
    <>
      <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">영수증 사진으로 자동 작성</p>
          <p className="break-keep text-xs text-slate-600">영수증 사진(여러 장 가능)을 고르면 납품처·납품일·품목·금액을 읽어 채우고, 사진은 영수증 칸에 첨부합니다.</p>
        </div>
        <Button type="button" className="h-11 shrink-0" disabled={disabled || files.length > 0} onClick={() => inputRef.current?.click()}>
          <ScanText className="mr-1.5 h-4 w-4" /> 영수증 사진 고르기
        </Button>
        <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePick} />
      </div>
      <ReceiptAutofillDialog
        files={files}
        knownHashes={knownHashes.current}
        knownKeys={knownKeys.current}
        onClose={() => setFiles([])}
        onApply={handleApply}
      />
    </>
  );
}
