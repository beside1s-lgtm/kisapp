'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, ExternalLink, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

/** 공개 신청 링크 공유 상자: 주소 복사 · 새 창 열기 · QR 코드 (안내문에 붙여 넣기) */
export function LinkShareBox({ path, label }: { path: string; label: string }) {
  const { toast } = useToast();
  const [url, setUrl] = useState(path);
  const [qr, setQr] = useState('');
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    setUrl(`${window.location.origin}${path}`);
  }, [path]);

  useEffect(() => {
    if (!showQr || !url.startsWith('http')) return;
    QRCode.toDataURL(url, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(''));
  }, [showQr, url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: '링크를 복사했습니다', description: '안내문이나 메시지에 붙여 넣어 보내세요.' });
    } catch {
      toast({ variant: 'destructive', title: '복사하지 못했습니다', description: '주소를 길게 눌러 직접 복사해 주세요.' });
    }
  };

  return (
    <div className="rounded-xl border border-primary/20 bg-[#eef6fc] p-2.5 space-y-2">
      <div className="text-xs font-bold text-slate-800">{label}</div>
      <div className="flex items-center gap-1.5 min-w-0">
        <code className="flex-1 min-w-0 truncate text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-800">{url}</code>
        <Button type="button" size="sm" variant="outline" className="h-8 px-2 shrink-0" onClick={copy} title="링크 복사">
          <Copy className="w-3.5 h-3.5 sm:mr-1" /><span className="hidden sm:inline">복사</span>
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8 px-2 shrink-0" onClick={() => window.open(url, '_blank', 'noopener')} title="새 창에서 열기">
          <ExternalLink className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" size="sm" variant={showQr ? 'default' : 'outline'} className="h-8 px-2 shrink-0" onClick={() => setShowQr((v) => !v)} title="QR 코드">
          <QrCode className="w-3.5 h-3.5" />
        </Button>
      </div>
      {showQr && (
        <div className="flex flex-col items-center gap-1 pt-1">
          {qr ? <img src={qr} alt={`${label} QR 코드`} className="w-40 h-40 bg-white p-1 rounded-md border" /> : <span className="text-xs text-slate-600">QR 코드를 만드는 중…</span>}
          {qr && <a href={qr} download={`${label}_QR.png`} className="text-xs font-bold text-primary underline">QR 이미지 저장</a>}
        </div>
      )}
    </div>
  );
}
