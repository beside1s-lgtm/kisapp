'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

const useIsoLayoutEffect = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;
const MAX_FIT = 3;

/**
 * 버튼 묶음 — 폭이 좁아져도 절대 줄이 바뀌지 않는다 (전역 UI 표준).
 * 자리가 모자라면 단계적으로 줄인다: 0 기본 → 1 작은 글씨·짧은 이름 → 2 아이콘 위, 글씨 아래 → 3 가장 작은 글씨.
 * 좁을 때 숨길 글자는 <span data-long>, 좁을 때만 보일 글자는 <span data-short> 로 감싼다.
 */
export function ButtonRow({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const ref = React.useRef<HTMLDivElement>(null);

  const fit = React.useCallback(() => {
    const el = ref.current;
    if (!el || !el.clientWidth) return;
    for (let level = 0; level <= MAX_FIT; level++) {
      el.dataset.fit = String(level);
      if (el.scrollWidth <= el.clientWidth) break;
    }
  }, []);

  // 버튼 수·글자가 바뀔 때마다 다시 맞춘다
  useIsoLayoutEffect(fit);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = 0;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    ro.observe(el);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [fit]);

  return (
    <div
      ref={ref}
      className={cn(
        'flex w-full flex-nowrap items-stretch gap-1.5 overflow-hidden p-0.5',
        '[&>button]:h-11 [&>button]:shrink-0 [&>button]:gap-1.5 [&_[data-short]]:hidden',
        // 1단계부터: 짧은 이름
        '[&:not([data-fit="0"])_[data-long]]:hidden [&:not([data-fit="0"])_[data-short]]:inline',
        '[&[data-fit="1"]]:gap-1 [&[data-fit="1"]>button]:gap-1 [&[data-fit="1"]>button]:px-2 [&[data-fit="1"]>button]:text-xs',
        // 2·3단계: 아이콘 아래 글씨, 같은 너비로 나눔
        '[&[data-fit="2"]]:gap-1 [&[data-fit="2"]>button]:flex-1 [&[data-fit="2"]>button]:flex-col [&[data-fit="2"]>button]:gap-0.5 [&[data-fit="2"]>button]:px-1 [&[data-fit="2"]>button]:text-[11px] [&[data-fit="2"]>button]:leading-tight',
        '[&[data-fit="3"]]:gap-0.5 [&[data-fit="3"]>button]:flex-1 [&[data-fit="3"]>button]:flex-col [&[data-fit="3"]>button]:gap-0.5 [&[data-fit="3"]>button]:px-0 [&[data-fit="3"]>button]:text-[10px] [&[data-fit="3"]>button]:leading-tight [&[data-fit="3"]>button]:tracking-tighter',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
