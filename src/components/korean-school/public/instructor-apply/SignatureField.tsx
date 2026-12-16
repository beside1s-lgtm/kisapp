'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SignaturePad, type SignaturePadRef } from '@/components/ui/signature-pad';

export interface SignatureFieldRef {
  /** 비어 있으면 '' — 아니면 가로 최대 480px로 줄인 PNG data URL (불러온 서명을 쓰면 그 서명) */
  getDataUrl: () => string;
  focus: () => void;
}

/** 신청인 서명 (지원서 출력의 신청인 서명란에 들어감). preset: 불러온 이전 서명 */
export const SignatureField = forwardRef<SignatureFieldRef, { error?: string; onChange: (empty: boolean) => void; preset?: string }>(function SignatureField({ error, onChange, preset }, ref) {
  const padRef = useRef<SignaturePadRef>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [usePreset, setUsePreset] = useState(false);

  useEffect(() => {
    if (preset) {
      setUsePreset(true);
      onChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  useImperativeHandle(ref, () => ({
    getDataUrl: () => {
      if (usePreset && preset) return preset;
      const pad = padRef.current;
      if (!pad || pad.isEmpty()) return '';
      const src = pad.getTrimmedCanvas();
      const scale = Math.min(1, 480 / Math.max(1, src.width));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(src.width * scale));
      out.height = Math.max(1, Math.round(src.height * scale));
      out.getContext('2d')?.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
    focus: () => {
      boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      boxRef.current?.focus();
    },
  }), [usePreset, preset]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold">신청인 서명<span className="text-destructive ml-0.5" aria-label="필수">*</span></span>
        {usePreset && preset ? (
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => { setUsePreset(false); onChange(true); }}><PenLine className="w-4 h-4 mr-1" />새로 쓰기</Button>
        ) : (
          <div className="flex gap-1.5">
            {preset && <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => { setUsePreset(true); onChange(false); }}>이전 서명 쓰기</Button>}
            <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => { padRef.current?.clear(); onChange(true); }}><Eraser className="w-4 h-4 mr-1" />다시 쓰기</Button>
          </div>
        )}
      </div>
      <div ref={boxRef} tabIndex={-1} className={`rounded-xl border-2 border-dashed bg-white outline-none ${error ? 'border-destructive' : 'border-slate-300'}`} aria-label="서명 칸">
        {usePreset && preset ? (
          <div className="h-36 flex items-center justify-center">
            <img src={preset} alt="불러온 서명" className="max-h-28 max-w-[80%] object-contain" />
          </div>
        ) : (
          <SignaturePad ref={padRef} containerClassName="h-36 w-full" onChange={onChange} />
        )}
      </div>
      <p className="text-xs text-slate-600 break-keep">
        {usePreset && preset ? '불러온 서명을 씁니다. 바꾸려면 [새로 쓰기]를 누르세요.' : '손가락이나 마우스로 이름을 써 주세요. 지원서의 신청인 서명란에 들어갑니다.'}
      </p>
      {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
    </div>
  );
});
