'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Trans } from 'react-i18next';
import { useTranslation } from '@/hooks/use-translation';

export function AppFooter({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [isStandalone, setIsStandalone] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    setIsMounted(true);

    const checkStandalone = () => {
      const isStandaloneMode =
        typeof window !== 'undefined' &&
        (window.matchMedia('(display-mode: standalone)').matches ||
          (window.navigator as any).standalone === true ||
          /Electron\//.test(window.navigator.userAgent)); // KIS 메신저(PC)에서 연 웹앱 창도 앱처럼 쓰므로 설치 안내 숨김
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches);
    };
    mediaQuery.addEventListener?.('change', handleDisplayModeChange);

    const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
    setIsIos(/iphone|ipad|ipod/.test(userAgent));

    return () => {
      mediaQuery.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const handleInstallClick = async () => {
    // 1. 브라우저 PWA 설치 프롬프트가 준비되어 있는 경우 즉시 실행
    const globalPrompt = typeof window !== 'undefined' ? (window as any).__deferredPwaPrompt : null;
    if (globalPrompt) {
      try {
        globalPrompt.prompt();
        const { outcome } = await globalPrompt.userChoice;
        if (outcome === 'accepted') {
          (window as any).__deferredPwaPrompt = null;
          setIsStandalone(true);
        }
        return;
      } catch (err) {
        console.warn('PWA prompt error:', err);
      }
    }

    // 2. 전역 PWA 이벤트 발송
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('trigger-pwa-install'));
    }

    // 3. iOS Safari는 직접 설치 불가이므로 안내 모달 표시, 그 외는 표시 안 함
    if (isIos) {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <footer
        className={cn(
          'border-t border-slate-200/80 py-2 sm:py-2.5 text-center text-xs text-muted-foreground bg-card/60 backdrop-blur-xs no-print print:hidden w-full overflow-x-hidden shrink-0',
          className
        )}
      >
        <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-6 px-3 max-w-4xl mx-auto">
          {/* 전용 앱으로 접속하지 않은 경우 개인정보처리방침 바로 위에 전용 앱 설치 버튼 노출 */}
          {/* 전용 앱으로 접속하지 않은 경우 개인정보처리방침 바로 위에 전용 앱 설치 버튼 노출 */}
          {isMounted && !isStandalone && (
            <div className="flex items-center justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleInstallClick}
                className="h-7 px-3 rounded-full border-primary/30 hover:border-primary/60 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Download className="w-3 h-3 text-primary stroke-[2.2]" />
                <span>{t('ui.sidebar.install_app')}</span>
                <span className="text-[9px] bg-primary text-primary-foreground font-extrabold px-1.5 py-0.2 rounded-full ml-0.5">
                  {t('ui.sidebar.install')}
                </span>
              </Button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-center items-center gap-1 sm:gap-4">
            <span>© {new Date().getFullYear()} {t('ui.footer.portal_name')}. All rights reserved.</span>
            <Link
              href="/privacy"
              className="font-semibold text-primary hover:underline transition-all"
            >
              {t('ui.footer.privacy')}
            </Link>
          </div>
        </div>
      </footer>

      {/* 모바일 및 브라우저 전용 앱 설치 안내 모달 */}
      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
        >
          <div className="bg-white text-slate-900 w-full max-w-sm rounded-3xl p-5 shadow-2xl border flex flex-col gap-4 animate-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-xs">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{t('ui.footer.install_guide_title')}</h3>
                  <p className="text-[11px] text-slate-500">
                    {t('ui.footer.install_guide_desc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
                aria-label={t('close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIos ? (
              <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 p-3.5 rounded-2xl border">
                <div className="font-bold text-primary pb-1 border-b text-xs flex items-center gap-1.5">
                  <span>{t('ui.footer.ios_title')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    1
                  </span>
                  <p>
                    <Trans i18nKey="ui.footer.ios_step1" components={{ b: <strong />, icon: <Share className="inline w-3 h-3 text-primary mx-0.5" /> }} />
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    2
                  </span>
                  <p>
                    <Trans i18nKey="ui.footer.ios_step2" components={{ b: <strong />, icon: <PlusSquare className="inline w-3 h-3 text-primary mx-0.5" /> }} />
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    3
                  </span>
                  <p><Trans i18nKey="ui.footer.ios_step3" components={{ b: <strong /> }} /></p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 p-3.5 rounded-2xl border">
                <div className="font-bold text-primary pb-1 border-b text-xs flex items-center gap-1.5">
                  <span>{t('ui.footer.android_title')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    1
                  </span>
                  <p>
                    <Trans i18nKey="ui.footer.android_step1" components={{ b: <strong /> }} />
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    2
                  </span>
                  <p>
                    <Trans i18nKey="ui.footer.android_step2" components={{ b: <strong /> }} />
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4.5 h-4.5 rounded-full bg-primary/10 text-primary font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                    3
                  </span>
                  <p>{t('ui.footer.android_step3')}</p>
                </div>
              </div>
            )}

            <Button
              type="button"
              className="w-full bg-primary hover:bg-primary/90 font-bold text-xs h-9 rounded-xl text-primary-foreground cursor-pointer shadow-xs shadow-primary/20"
              onClick={() => setShowGuideModal(false)}
            >
              {t('ui.footer.got_it')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
