'use client';

import React, { useState } from 'react';
import { PhotoPickButton } from '@/components/teacher/inspection/InspectionFieldBits';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';
import { readQrImage } from '@/lib/payment/readQrImage';
import { parseVietQr, vietBankName } from '@/lib/payment/vietqr';
import { uploadInspectionImage } from '@/lib/services/inspectionService';
import type { StaffDevPayQr } from '@/lib/types/staffDevFinance';
import { Field, errorText } from './FinanceBits';

/** 회비 통장 QR 등록 — 베트남 계좌 QR은 계좌만 읽어 두고, 그 밖의 QR은 사진을 그대로 쓴다 */
export function DuesQrField({ value, error, onChange, onBusy }: {
  value: StaffDevPayQr | null;
  error?: string;
  onChange: (v: StaffDevPayQr | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState('');

  const pick = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    onBusy(true);
    setReadError('');
    try {
      const text = await readQrImage(file);
      if (!text) throw new Error('사진에서 QR을 찾지 못했습니다. 은행 앱의 "내 QR" 화면을 캡처해 올려 주세요.');
      const vietqr = parseVietQr(text);
      onChange(vietqr ? { vietqr } : { image: await uploadInspectionImage(file, user?.uid || '', 'photo') });
    } catch (e) {
      setReadError(errorText(e));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };

  return (
    <Field id="dr-qr" label="회비 통장 QR" error={readError || error}>
      {value && (
        <div className="flex items-center justify-between gap-2 rounded-lg border bg-slate-50 px-3 py-1.5">
          {value.vietqr ? (
            <div className="min-w-0 text-sm">
              <p className="break-all font-semibold text-slate-900">{vietBankName(value.vietqr.bin)} {value.vietqr.accountNo}</p>
              <p className="break-keep text-xs text-slate-700">회원에게는 회비 금액이 든 QR로 보냅니다.</p>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.image?.url} alt="등록한 QR" className="h-14 w-14 shrink-0 rounded-md border bg-white object-contain" />
              <p className="break-keep text-xs text-slate-700">베트남 계좌이체 QR이 아니어서 금액은 넣을 수 없습니다. 올린 QR을 그대로 보냅니다.</p>
            </div>
          )}
          <Button type="button" variant="ghost" size="sm" className="h-11 shrink-0" disabled={busy} onClick={() => onChange(null)}>지우기</Button>
        </div>
      )}
      <PhotoPickButton id="dr-qr" label={value ? 'QR 바꾸기' : 'QR 사진 올리기'} busy={busy} multiple={false} invalid={!!(readError || error)} onFiles={pick} className="h-11" />
    </Field>
  );
}
