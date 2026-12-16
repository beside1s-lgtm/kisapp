'use client';

import React from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import type { InspectionData, InspectionItem } from '@/lib/types/inspection';
import {
  computeInvoice,
  displayUnitPrice,
  emptyItem,
  formatRate,
  itemAmount,
  formatVnd,
  parseAmount,
  parseQty,
  parseRate,
  requiresPhoto,
  UNIT_SUGGESTIONS,
  type InspectionErrors,
} from '@/lib/inspection/inspectionRules';
import { errorClass, FieldError, PhotoPickButton, PhotoThumb } from './InspectionFieldBits';
import { useTranslation } from '@/hooks/use-translation';

// 데스크톱 한 줄: 품명 | 모델명 | 단위 | 계약 | 검수 | 단가 | 금액 | 사진 | 삭제
const ROW_GRID =
  'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_3.5rem_4rem_4rem_7rem_7.5rem_6.5rem_2.5rem] md:items-start md:gap-2';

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
  const { t } = useTranslation();
  const invoice = computeInvoice(data);
  const [rateText, setRateText] = React.useState(data.taxRate ? formatRate(data.taxRate) : '');
  // 다시 쓰기 등으로 세율이 밖에서 바뀌면 입력칸도 맞춘다
  React.useEffect(() => {
    if (parseRate(rateText) !== (Number(data.taxRate) || 0)) setRateText(data.taxRate ? formatRate(data.taxRate) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.taxRate]);

  const updateItem = (id: string, patch: Partial<InspectionItem>) =>
    onChange({
      items: data.items.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        // 검수 수량은 손대기 전까지 계약 수량을 따라간다
        if (patch.contractQty !== undefined && it.inspectedQty === it.contractQty) next.inspectedQty = patch.contractQty;
        // 금액 = 단가 × 계약 수량 (자동 계산)
        const price = next.unitPrice ?? displayUnitPrice(it);
        next.unitPrice = price;
        next.amount = itemAmount(price, next.contractQty);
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
        <span>{t('c.teacher.inspection.InspectionItemsSection.1')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.2')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.3')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.4')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.5')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.6')}</span>
        <span>{t('c.teacher.inspection.InspectionItemsSection.7')}</span>
        <span>{t('lost_and_found.photo')}</span>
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
                    {t('c.teacher.inspection.InspectionItemsSection.8', { v: idx + 1 })}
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
                    {t('c.teacher.inspection.InspectionItemsSection.2')}
                  </Label>
                  <Input id={`insp-${k('model')}`} value={it.model || ''} onChange={(e) => updateItem(it.id, { model: e.target.value })} className="h-10" />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label htmlFor={`insp-${k('unit')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    {t('c.teacher.inspection.InspectionItemsSection.3')}
                  </Label>
                  <Input id={`insp-${k('unit')}`} list="insp-unit-list" value={it.unit || ''} onChange={(e) => updateItem(it.id, { unit: e.target.value })} className="h-10" />
                </div>
                <div className="col-span-3 md:col-span-1">
                  <Label htmlFor={`insp-${k('qty')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    {t('c.teacher.inspection.InspectionItemsSection.4')}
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
                <div className="col-span-3 md:col-span-1">
                  <Label htmlFor={`insp-${k('inspected')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    {t('c.teacher.inspection.InspectionItemsSection.5')}
                  </Label>
                  <Input
                    id={`insp-${k('inspected')}`}
                    inputMode="decimal"
                    value={String(it.inspectedQty ?? '')}
                    onChange={(e) => updateItem(it.id, { inspectedQty: parseQty(e.target.value) })}
                    className={`h-10 text-center ${qtyDiffers ? 'border-amber-400' : ''}`}
                  />
                </div>
                <div className="col-span-3 md:col-span-1">
                  <Label htmlFor={`insp-${k('price')}`} className="text-xs font-bold text-slate-600 md:sr-only">
                    {t('c.teacher.inspection.InspectionItemsSection.6')}
                  </Label>
                  <Input
                    id={`insp-${k('price')}`}
                    inputMode="numeric"
                    value={displayUnitPrice(it) ? formatVnd(displayUnitPrice(it)) : ''}
                    onChange={(e) => updateItem(it.id, { unitPrice: parseAmount(e.target.value) })}
                    aria-invalid={!!errors[k('price')] || undefined}
                    className={`h-10 text-right tabular-nums ${errorClass(!!errors[k('price')])}`}
                  />
                </div>
                <div className="col-span-3 md:col-span-1">
                  <span className="text-xs font-bold text-slate-600 md:sr-only">{t('c.teacher.inspection.InspectionItemsSection.7')}</span>
                  <div
                    aria-label={t('c.teacher.inspection.InspectionItemsSection.9', { v: idx + 1 })}
                    className="flex h-10 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-bold tabular-nums text-slate-900"
                  >
                    {formatVnd(it.amount)}
                  </div>
                </div>
                <div className="col-span-5 flex items-center gap-2 md:col-span-1">
                  <PhotoPickButton
                    id={`insp-${k('photo')}`}
                    label={t('lost_and_found.photo')}
                    count={photos.length}
                    busy={uploadingItemId === it.id}
                    invalid={!!photoErr}
                    onFiles={(files) => onAddPhotos(it.id, files)}
                  />
                  {needPhoto &&
                    (photos.length > 0 ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label={t('c.teacher.inspection.InspectionItemsSection.10')} />
                    ) : (
                      <span className="whitespace-nowrap rounded-md bg-[#B01E23] px-1.5 py-0.5 text-[11px] font-bold text-white">
                        {t('c.teacher.inspection.InspectionItemsSection.11')}
                      </span>
                    ))}
                </div>
                <div className="col-span-1 flex justify-end md:col-span-1">
                  {data.items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('c.teacher.inspection.InspectionItemsSection.12', { v: idx + 1 })}
                      className="h-10 w-10 text-slate-500"
                      onClick={() => removeItem(it.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              <FieldError message={errors[k('name')] || errors[k('qty')] || errors[k('price')] || photoErr} />
              {qtyDiffers && !errors[k('qty')] && (
                <p className="mt-1 text-xs font-semibold text-amber-700">{t('c.teacher.inspection.InspectionItemsSection.13')}</p>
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

      <div className="flex flex-wrap items-start justify-between gap-3 border-t pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 gap-1 font-semibold"
            onClick={() => onChange({ items: [...data.items, emptyItem()] })}
          >
            <Plus className="h-4 w-4" /> {' '}{t('c.teacher.inspection.InspectionItemsSection.14')}
          </Button>
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-700">
            <Checkbox
              checked={!!data.taxEnabled}
              onCheckedChange={(v) => {
                const on = v === true;
                // 세율을 비워 두면 세금이 빠지므로 처음 켤 때 기본 8%를 채운다
                if (on && !(Number(data.taxRate) > 0)) {
                  setRateText('8');
                  onChange({ taxEnabled: true, taxRate: 8 });
                } else onChange({ taxEnabled: on });
              }}
              aria-label={t('c.teacher.inspection.InspectionItemsSection.15')}
            />
            {t('c.teacher.inspection.InspectionItemsSection.15')}
          </label>
          {data.taxEnabled && (
            <div className="flex items-center gap-1">
              <Label htmlFor="insp-taxRate" className="sr-only">
                {t('c.teacher.inspection.InspectionItemsSection.16')}
              </Label>
              <Input
                id="insp-taxRate"
                inputMode="decimal"
                value={rateText}
                onChange={(e) => {
                  const t = e.target.value.replace(/[^0-9.]/g, '');
                  setRateText(t);
                  onChange({ taxRate: parseRate(t) });
                }}
                aria-invalid={!!errors.taxRate || undefined}
                className={`h-10 w-20 text-right tabular-nums ${errorClass(!!errors.taxRate)}`}
              />
              <span className="text-sm font-semibold text-slate-700">%</span>
            </div>
          )}
        </div>
        <dl className="ml-auto min-w-[14rem] space-y-0.5 text-sm">
          {invoice.taxEnabled && (
            <>
              <div className="flex justify-between gap-4 text-slate-600">
                <dt>{t('c.teacher.inspection.InspectionItemsSection.17')}</dt>
                <dd className="tabular-nums">{t('c.teacher.inspection.InspectionItemsSection.18', { v: formatVnd(invoice.supply) })}</dd>
              </div>
              <div className="flex justify-between gap-4 text-slate-600">
                <dt>{t('c.teacher.inspection.InspectionItemsSection.19', { v: formatRate(invoice.rate) })}</dt>
                <dd className="tabular-nums">{t('c.teacher.inspection.InspectionItemsSection.18', { v: formatVnd(invoice.tax) })}</dd>
              </div>
            </>
          )}
          <div className="flex items-baseline justify-between gap-4 font-bold text-slate-800">
            <dt>{invoice.taxEnabled ? t('c.teacher.inspection.InspectionItemsSection.20') : t('c.teacher.inspection.InspectionItemsSection.21')}</dt>
            <dd>
              <span className="text-lg tabular-nums text-primary">{formatVnd(invoice.grand)}</span> {' '}{t('c.teacher.inspection.InspectionItemsSection.22')}
            </dd>
          </div>
        </dl>
      </div>
      <FieldError message={errors.taxRate} />
    </section>
  );
}
