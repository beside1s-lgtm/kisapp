'use client';

import React, { useEffect, useState } from 'react';
import { Copy, Download, ExternalLink, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { BANK_APPS, DEFAULT_BANK_APP, bankAppLink } from '@/lib/payment/vietqr';
import { formatMoney } from '@/lib/services/staffDevBudgetService';
import { DUES_TRANSFER_MEMO, makeDuesPayQr, type DuesPayQr } from '@/lib/services/staffDevFinanceService';
import type { StaffDevDuesRound } from '@/lib/types/staffDevFinance';
import { errorText } from './FinanceBits';

const APP_KEY = 'kis_bank_app';
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isPhone = () => isIos() || /Android/.test(navigator.userAgent);

function savedApp(): string {
  try {
    const id = localStorage.getItem(APP_KEY);
    if (id && BANK_APPS.some((a) => a.id === id)) return id;
  } catch {}
  return DEFAULT_BANK_APP;
}

/** 회비 입금 — PC는 QR을 휴대폰으로 찍고, 휴대폰은 은행 앱을 연다. 실제 이체는 은행 앱에서 본인이 한다. */
export function DuesPayDialog({ round, onClose }: { round: StaffDevDuesRound | null; onClose: () => void }) {
  const { toast } = useToast();
  const [qr, setQr] = useState<DuesPayQr | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState('');
  const [phone, setPhone] = useState(false);
  const [appId, setAppId] = useState(DEFAULT_BANK_APP);

  useEffect(() => {
    if (!round) return;
    let live = true;
    setQr(null);
    setFile(null);
    setFailed('');
    setPhone(isPhone());
    setAppId(savedApp());
    makeDuesPayQr(round)
      .then(async (made) => {
        if (!live) return;
        setQr(made);
        // 아이폰 공유 창은 누른 직후에만 열리므로 저장할 파일을 미리 만들어 둔다
        if (!made?.amountInQr) return;
        const blob = await (await fetch(made.image)).blob();
        if (live) setFile(new File([blob], 'hoi-phi-qr.png', { type: 'image/png' }));
      })
      .catch((e) => live && setFailed(errorText(e)));
    return () => {
      live = false;
    };
  }, [round]);

  if (!round) return null;
  const to = round.currency === 'VND' ? round.payQr?.vietqr : undefined;
  const app = BANK_APPS.find((a) => a.id === appId) || BANK_APPS[0];
  const link = to ? bankAppLink(app, to, round.amount, DUES_TRANSFER_MEMO) : null;

  const pickApp = (id: string) => {
    setAppId(id);
    try {
      localStorage.setItem(APP_KEY, id);
    } catch {}
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${label}을(를) 복사했습니다.` });
    } catch {
      toast({ variant: 'destructive', title: '복사하지 못했습니다', description: text });
    }
  };

  const saveQr = async () => {
    if (!file) return;
    if (isIos() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') toast({ variant: 'destructive', title: 'QR을 저장하지 못했습니다', description: 'QR을 길게 눌러 저장해 주세요.' });
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast({ title: 'QR을 저장했습니다.' });
  };

  const openApp = link && (
    <Button asChild className="h-11 w-full">
      <a href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1.5 h-4 w-4" /> {link.filled ? '' : '2. '}{app.name} 열기</a>
    </Button>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-sm overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>회비 입금</DialogTitle>
          <DialogDescription className="break-keep">{round.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-center text-2xl font-black tabular-nums text-slate-900">{formatMoney(round.amount, round.currency)}</p>
          {failed ? (
            <p role="alert" className="text-center text-sm text-destructive">{failed}</p>
          ) : qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr.image} alt="회비 입금 QR" className="mx-auto h-52 w-52 rounded-lg border bg-white object-contain" />
          ) : (
            <div className="mx-auto flex h-52 w-52 items-center justify-center rounded-lg border"><Loader2 className="h-5 w-5 animate-spin text-slate-500" /></div>
          )}
          {!phone && qr && (
            <p className="break-keep text-center text-sm text-slate-700">
              {qr.amountInQr ? '휴대폰 은행 앱으로 찍으면 계좌와 금액이 입력됩니다.' : '휴대폰 은행 앱으로 찍은 뒤 금액을 직접 입력해 주세요.'}
            </p>
          )}

          {to ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5">
              <p className="min-w-0 break-all text-sm text-slate-900">{qr?.accountText}</p>
              <Button variant="ghost" size="sm" className="h-11 shrink-0" onClick={() => copy(to.accountNo, '계좌번호')}><Copy className="mr-1 h-4 w-4" /> 복사</Button>
            </div>
          ) : (
            round.account && <p className="break-all text-center text-sm text-slate-700">{round.account}</p>
          )}

          {phone && link && (
            <div className="space-y-2">
              <Label htmlFor="pay-app">내 은행 앱</Label>
              <select id="pay-app" value={appId} onChange={(e) => pickApp(e.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-base">
                {BANK_APPS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              {link.filled ? (
                <>
                  <p className="break-keep text-xs text-slate-700">은행 앱이 계좌와 금액이 입력된 상태로 열립니다. 계좌와 금액은 앱 연결 서비스(vietqr.io)를 거쳐 전달됩니다.</p>
                  {openApp}
                </>
              ) : (
                <>
                  <p className="break-keep text-xs text-slate-700">이 은행 앱은 금액을 바로 넘겨받지 못합니다. QR을 저장한 뒤 앱의 QR 이체 화면에서 저장한 사진을 불러오면 금액이 입력됩니다.</p>
                  <Button variant="outline" className="h-11 w-full" disabled={!file} onClick={saveQr}><Download className="mr-1.5 h-4 w-4" /> 1. QR 저장</Button>
                  {openApp}
                </>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11" onClick={onClose}>닫기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
