'use client';

import React from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { InspectionData, InspectionItem } from '@/lib/types/inspection';
import {
  computeTotals,
  emptyItem,
  formatVnd,
  parseAmount,
  parseQty,
  requiresPhoto,
  UNIT_SUGGESTIONS,
  type InspectionErrors,
} from '@/lib/inspection/inspectionRules';
import { errorClass, FieldError, PhotoPickButton, PhotoThumb } from './InspectionFieldBits';

// 데스크톱 한 줄: 품명 | 모델명 | 단위 | 계약 | 검수 | 금액 | 사진 | 삭제
const ROW_GRID =
  'md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_4.5rem_4.5rem_4.5rem_8.5rem_8.5rem_2.5rem] md:items-start md:gap-2';

/** 2. 검수 내역 (품목 + 품목별 검수 사진) */
export function InspectionItemsSection({
  data,
  errors,
  uploadingItemId,
  onChange,
  onAddPhotos,
}: {
  data: InspectionData;
  errors: InspectionErrors;
  uploadingItemId: string | null;
  onChange: (patch: Partial<InspectionData>) => void;
  onAddPhotos: (itemId: string, files: File[]) => void;
}) {
  const totals = computeTotals(data.items);

  const updateItem = (id: string, patch: Partial<InspectionItem>) =>
    onChange({
      items: data.items.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        // 검수 수량은 손대기 전까지 계약 수량을 따라간다
        if (patch.contractQty !== undefined && it.inspectedQty === it.contractQty) next.inspectedQty = patch.contractQty;
        return next;
      }),
    });

  const removeItem = (id: string) =>
    onChange({
      items: data.items.filter((it) => it.id !== id),
      photos: data.photos.filter((p) => p.itemId !== id),
    });

  return (
    <section className="space-y-2">
      <datalist id="insp-unit-list">
        {UNIT_SUGGESTIONS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>

      <div className={`hidden ${ROW_GRID} text-xs font-bold text-slate-600`}>
        <span>품명 *</span>
        <span>모델명·규격</span>
        <span>단위</span>
        <span>계약 수량</span>
        <span>검수 수량</span>
        <span>금액(동) *</span>
        <span>사진</span>
        <span />
      </div>

      <div className="space-y-2">
        {data.items.map((it, idx) => {
          const k = (f: string) => `item-${it.id}-${f}`;
          const photos = data.photos.filter((p) => p.itemId === it.id);
          const needPhoto = requiresPhoto(it);
          const photoErr = errors[k('photo')];
          const qtyDiffers = it.inspectedQty !== it.contractQty;
          return (
            <div key={it.id} className="rounded-xl border border-slate-200 bg-white p-3 md:border-0 md:p-0">
              <div className={`grid grid-cols-6 gap-2 ${ROW_GRID}`}>
                <div className="col-span-6 md:col-span-1">
                  <Label htmlFor={`insp-${k('name')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    {idx + 1}. 품명 *
                  </Label>
                  <Input
                    id={`insp-${k('name')}`}
                    value={it.name}
                    onChange={(e) => updateItem(it.id, { name: e.target.value })}
                    aria-invalid={!!errors[k('name')] || undefined}
                    className={`h-10 ${errorClass(!!errors[k('name')])}`}
                  />
                </div>
                <div className="col-span-4 md:col-span-1">
                  <Label htmlFor={`insp-${k('model')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    모델명·규격
                  </Label>
                  <Input id={`insp-${k('model')}`} value={it.model || ''} onChange={(e) => updateItem(it.id, { model: e.target.value })} className="h-10" />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label htmlFor={`insp-${k('unit')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    단위
                  </Label>
                  <Input id={`insp-${k('unit')}`} list="insp-unit-list" value={it.unit || ''} onChange={(e) => updateItem(it.id, { unit: e.target.value })} className="h-10" />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label htmlFor={`insp-${k('qty')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    계약 수량
                  </Label>
                  <Input
                    id={`insp-${k('qty')}`}
                    inputMode="decimal"
                    value={it.contractQty ? String(it.contractQty) : ''}
                    onChange={(e) => updateItem(it.id, { contractQty: parseQty(e.target.value) })}
                    aria-invalid={!!errors[k('qty')] || undefined}
                    className={`h-10 text-center ${errorClass(!!errors[k('qty')])}`}
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label htmlFor={`insp-${k('inspected')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    검수 수량
                  </Label>
                  <Input
                    id={`insp-${k('inspected')}`}
                    inputMode="decimal"
                    value={String(it.inspectedQty ?? '')}
                    onChange={(e) => updateItem(it.id, { inspectedQty: parseQty(e.target.value) })}
                    className={`h-10 text-center ${qtyDiffers ? 'border-amber-400' : ''}`}
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label htmlFor={`insp-${k('amount')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    금액(동) *
                  </Label>
                  <Input
                    id={`insp-${k('amount')}`}
                    inputMode="numeric"
                    value={it.amount ? formatVnd(it.amount) : ''}
                    onChange={(e) => updateItem(it.id, { amount: parseAmount(e.target.value) })}
                    aria-invalid={!!errors[k('amount')] || undefined}
                    className={`h-10 text-right tabular-nums ${errorClass(!!errors[k('amount')])}`}
                  />
                </div>
                <div className="col-span-5 flex items-center gap-2 md:col-span-1">
                  <PhotoPickButton
                    id={`insp-${k('photo')}`}
                    label="사진"
                    count={photos.length}
                    busy={uploadingItemId === it.id}
                    invalid={!!photoErr}
                    onFiles={(files) => onAddPhotos(it.id, files)}
                  />
                  {needPhoto &&
                    (photos.length > 0 ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="사진 첨부됨" />
                    ) : (
                      <span className="whitespace-nowrap rounded-md bg-[#B01E23] px-1.5 py-0.5 text-[11px] font-bold text-white">
                        사진 필수
                      </span>
                    ))}
                </div>
                <div className="col-span-1 flex justify-end md:col-span-1">
                  {data.items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`${idx + 1}번 품목 삭제`}
                      className="h-10 w-10 text-slate-500"
                      onClick={() => removeItem(it.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              <FieldError message={errors[k('name')] || errors[k('qty')] || errors[k('amount')] || photoErr} />
              {qtyDiffers && !errors[k('qty')] && (
                <p className="mt-1 text-xs font-semibold text-amber-700">검수 수량이 계약 수량과 다릅니다.</p>
              )}
              {photos.length > 0 && (
                <div className="mt-2 flex gap-3 overflow-x-auto overscroll-x-contain pb-1 pt-2">
                  {photos.map((p) => (
                    <PhotoThumb
                      key={p.id}
                      url={p.url}
                      onRemove={() => onChange({ photos: data.photos.filter((x) => x.id !== p.id) })}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <FieldError message={errors.items} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <Button
          type="button"
          variant="outline"
          className="h-10 gap-1 font-semibold"
          onClick={() => onChange({ items: [...data.items, emptyItem()] })}
        >
          <Plus className="h-4 w-4" /> 품목 추가
        </Button>
        <p className="text-sm font-bold text-slate-800">
          합계 <span className="ml-1 text-lg tabular-nums text-primary">{formatVnd(totals.amount)}</span> 동
        </p>
      </div>
    </section>
  );
}
