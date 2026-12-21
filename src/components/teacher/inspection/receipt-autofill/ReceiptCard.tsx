'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Loader2, Plus, Trash2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatVnd, newId, parseAmount, parseQty } from '@/lib/inspection/inspectionRules';
import { checkReceiptTotal, itemMismatch } from '@/lib/inspection/receiptParse';
import type { ReceiptDraft, ReceiptDraftItem } from './types';

const CHECK_TEXT = {
  match: { text: '품목 합계와 영수증 합계가 맞습니다.', cls: 'text-emerald-700' },
  match_with_tax: { text: '품목 합계 + 부가세가 영수증 합계와 맞습니다.', cls: 'text-emerald-700' },
  mismatch: { text: '품목 합계가 영수증 합계와 다릅니다. 빠진 품목이나 잘못 읽은 금액을 확인해 주세요.', cls: 'text-destructive' },
  no_total: { text: '영수증 합계를 찾지 못했습니다. 금액을 직접 확인해 주세요.', cls: 'text-amber-800' },
} as const;

/** 영수증 1장: 사진 ↔ 읽어 낸 납품처·날짜·품목을 나란히 보여 주고 고친다 */
export function ReceiptCard({
  no,
  receipt,
  onChange,
  onRemove,
}: {
  no: number;
  receipt: ReceiptDraft;
  onChange: (patch: Partial<ReceiptDraft>) => void;
  onRemove: () => void;
}) {
  const [showText, setShowText] = useState(false);
  const setItem = (id: string, patch: Partial<ReceiptDraftItem>) =>
    onChange({ items: receipt.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const included = receipt.items.filter((i) => i.include);
  const check = checkReceiptTotal(included, receipt.total, receipt.tax);
  const sum = included.reduce((s, i) => s + i.amount, 0);

  const badge =
    receipt.status === 'reading' ? (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
        <Loader2 className="h-3 w-3 animate-spin" /> 읽는 중
      </span>
    ) : receipt.status === 'failed' || receipt.items.length === 0 ? (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
        <AlertTriangle className="h-3 w-3" /> 직접 입력 필요
      </span>
    ) : check === 'match' || check === 'match_with_tax' ? (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> 인식 완료
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
        <XCircle className="h-3 w-3" /> 확인 필요
      </span>
    );

  return (
    <div className={cn('rounded-xl border p-3', receipt.skip ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white')}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-black text-slate-900">영수증 #{no}</span>
        {badge}
        {receipt.duplicateOf && (
          <span className="whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
            중복 의심: {receipt.duplicateOf}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {receipt.skip && (
            <Button type="button" variant="outline" className="h-11 px-3 text-sm" onClick={() => onChange({ skip: false })}>
              그래도 반영
            </Button>
          )}
          <Button type="button" variant="ghost" className="h-11 gap-1.5 px-3 text-sm text-slate-600 hover:text-destructive" onClick={onRemove} aria-label={`영수증 #${no} 빼기`}>
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">이 영수증 빼기</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <a href={receipt.previewUrl} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={receipt.previewUrl} alt={`영수증 #${no} 사진`} className="max-h-56 w-full rounded-lg border object-contain bg-slate-50" />
        </a>

        <div className="min-w-0 space-y-2">
          {receipt.status === 'failed' && (
            <p className="break-keep text-xs font-medium text-amber-900">
              {receipt.error || '글자를 읽지 못했습니다.'} 사진은 그대로 첨부되니 아래에 직접 입력하거나 검수조서에서 채워 주세요.
            </p>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] gap-2">
            <div>
              <label className="text-xs font-bold text-slate-600" htmlFor={`rc-vendor-${receipt.id}`}>납품처</label>
              <Input id={`rc-vendor-${receipt.id}`} className="mt-1 h-10" value={receipt.vendorName} onChange={(e) => onChange({ vendorName: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600" htmlFor={`rc-date-${receipt.id}`}>납품일</label>
              <Input id={`rc-date-${receipt.id}`} type="date" className="mt-1 h-10" value={receipt.date} onChange={(e) => onChange({ date: e.target.value })} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-600">
                  <th className="w-8 py-1"></th>
                  <th className="py-1">품명</th>
                  <th className="w-16 py-1">수량</th>
                  <th className="w-28 py-1">단가(동)</th>
                  <th className="w-28 py-1">금액(동)</th>
                  <th className="w-10 py-1"></th>
                </tr>
              </thead>
              <tbody>
                {receipt.items.map((it) => {
                  const bad = itemMismatch(it);
                  return (
                    <tr key={it.id} className={cn(!it.include && 'opacity-50')}>
                      <td className="py-1 pr-1">
                        <Checkbox checked={it.include} onCheckedChange={(v) => setItem(it.id, { include: !!v })} aria-label={`${it.name || '품목'} 반영`} />
                      </td>
                      <td className="py-1 pr-1">
                        <Input className="h-9" value={it.name} onChange={(e) => setItem(it.id, { name: e.target.value })} aria-label="품명" />
                      </td>
                      <td className="py-1 pr-1">
                        <Input className={cn('h-9 text-right', bad && 'border-destructive')} inputMode="decimal" value={it.qty || ''} onChange={(e) => setItem(it.id, { qty: parseQty(e.target.value) })} aria-label="수량" />
                      </td>
                      <td className="py-1 pr-1">
                        <Input className={cn('h-9 text-right', bad && 'border-destructive')} inputMode="numeric" value={formatVnd(it.unitPrice)} onChange={(e) => setItem(it.id, { unitPrice: parseAmount(e.target.value) })} aria-label="단가" />
                      </td>
                      <td className="py-1 pr-1">
                        <Input className={cn('h-9 text-right', bad && 'border-destructive')} inputMode="numeric" value={formatVnd(it.amount)} onChange={(e) => setItem(it.id, { amount: parseAmount(e.target.value) })} aria-label="금액" />
                      </td>
                      <td className="py-1">
                        <Button type="button" variant="ghost" className="h-9 w-9 p-0 text-slate-500" onClick={() => onChange({ items: receipt.items.filter((x) => x.id !== it.id) })} aria-label="품목 삭제">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {receipt.items.some((i) => i.include && itemMismatch(i)) && (
            <p className="break-keep text-xs font-medium text-destructive">붉은 칸: 단가 × 수량이 금액과 맞지 않습니다.</p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-9"
            onClick={() => onChange({ items: [...receipt.items, { id: newId(), name: '', qty: 1, unitPrice: 0, amount: 0, include: true }] })}
          >
            <Plus className="mr-1 h-4 w-4" /> 품목 추가
          </Button>

          {receipt.status !== 'reading' && (
            <div className="rounded-lg bg-slate-50 p-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>품목 합계 <b>{formatVnd(sum)}</b>동</span>
                {receipt.tax > 0 && <span>부가세 <b>{formatVnd(receipt.tax)}</b>동</span>}
                <label className="flex items-center gap-1">
                  영수증 합계
                  <Input className="h-8 w-28 text-right" inputMode="numeric" value={formatVnd(receipt.total)} onChange={(e) => onChange({ total: parseAmount(e.target.value) })} aria-label="영수증 합계" />
                  동
                </label>
              </div>
              {receipt.kind === 'order' && check === 'mismatch' ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="break-keep font-semibold text-amber-800">
                    주문 화면의 상품가 × 수량과 실제 결제액(할인·배송비 반영)이 다릅니다. 검수조서에는 보통 실제 결제액을 적습니다.
                  </p>
                  {included.length === 1 && included[0].qty > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9"
                      onClick={() =>
                        setItem(included[0].id, { amount: receipt.total, unitPrice: receipt.total / included[0].qty })
                      }
                    >
                      결제액 {formatVnd(receipt.total)}동으로 맞추기
                    </Button>
                  )}
                </div>
              ) : (
                <p className={cn('mt-1 break-keep font-semibold', CHECK_TEXT[check].cls)}>{CHECK_TEXT[check].text}</p>
              )}
              {receipt.kind === 'invoice' && (
                <p className="mt-1 break-keep text-slate-600">전자 부가세 계산서로 읽었습니다. 품목 금액은 세전 금액이며, 반영하면 세율이 자동 적용됩니다.</p>
              )}
            </div>
          )}

          {receipt.rawText && (
            <div>
              <button type="button" className="flex min-h-9 items-center gap-1 text-xs font-semibold text-slate-600" onClick={() => setShowText((v) => !v)}>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showText && 'rotate-180')} /> 읽은 글자 원문 {showText ? '접기' : '보기'}
              </button>
              {showText && <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-100 p-2 text-xs text-slate-700">{receipt.rawText}</pre>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
