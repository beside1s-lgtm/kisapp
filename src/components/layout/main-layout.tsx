
'use client';
import type { FC, ReactNode } from 'react';
import React from 'react';
import Link from 'next/link';
import { Home, LogOut, ArrowLeft, Bus, ShieldAlert, Loader2, User as UserIcon, MessageCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { ProfileModal } from '../profile-modal';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/use-translation';
import { LanguageSwitcher } from './language-switcher';
import { MobileBottomNav } from './mobile-bottom-nav';
import { cn } from '@/lib/utils';
import { EvidenceApprovalNotice } from '@/components/afterschool/EvidenceApprovalNotice';

interface MainLayoutProps {
  children: ReactNode;
  headerContent?: ReactNode;
  titleActions?: ReactNode;
  rightActions?: ReactNode;
  hideTitle?: boolean;
  mobileHeaderRow1?: ReactNode;
  mobileSubHeader?: ReactNode;
  title?: ReactNode;
  contentClassName?: string;
  hideMobileBottomNav?: boolean;
  isFixedScreen?: boolean;
}

export const MainLayout: FC<MainLayoutProps> = ({ 
  children, 
  headerContent, 
  titleActions, 
  rightActions,
  hideTitle = false, 
  mobileHeaderRow1,
  mobileSubHeader,
  title,
  contentClassName,
  hideMobileBottomNav = false,
  isFixedScreen = false,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  // 휴대폰 여부 — KIS 메신저 바로가기 버튼은 휴대폰에서만 표시 (PC는 데스크톱 메신저 앱 사용)
  const [isPhone, setIsPhone] = React.useState(false);
  React.useEffect(() => { setIsPhone(/Android|iPhone|iPod/i.test(navigator.userAgent)); }, []);
  const { user, profile, logout, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  
  const getPageTitle = () => {
    const currentPath = pathname.split('/')[1];
    return t(`page.title.${currentPath || 'home'}`);
  }

  const renderMobileTitle = () => {
    if (typeof title === 'string' && (title.includes('전자결재 대시보드') || title === t('ui.inbox.page_title'))) {
      return t('ui.common.dashboard');
    }
    return title || getPageTitle();
  };

  const handleLogout = async () => {
      try {
        await logout();
        toast({ title: t('logout.success'), description: t('logout.success.description') });
      } catch (error) {
        toast({ title: t('logout.error'), description: t('logout.error.description'), variant: 'destructive' });
      }
  }

  if (authLoading) {
    // 공개 페이지(/teacher/bus, /attendance/share/)는 인증 로딩 중에도 스피너 없이 바로 표시
    const isPublicPathForLoading = pathname === '/teacher/bus' || pathname.startsWith('/attendance/share/');
    if (!isPublicPathForLoading) {
      return (
        <div className="flex flex-col justify-center items-center h-screen bg-background gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground font-semibold">{t('loading.auth')}</p>
        </div>
      );
    }
  }

  // 비로그인 사용자 접근 통제 가드:
  // /teacher/bus (스쿨버스 선생님 페이지) 및 /attendance/share/ (외부 강사용 공유 출석부)만
  // 비로그인 접근이 허용되며, 그 외의 모든 MainLayout 페이지는 비로그인 시 접근 불가 화면을 노출하고 로그인을 요구함.
  const isPublicPage = pathname === '/teacher/bus' || pathname.startsWith('/attendance/share/');
  if (!authLoading && !user && !isPublicPage) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-4 font-sans text-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-200/80 max-w-md w-full flex flex-col items-center">
          <div className="w-16 h-16 bg-rose-100 rounded-2xl flex items-center justify-center mb-4 text-rose-600">
            <ShieldAlert className="w-9 h-9 stroke-[2]" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">{t('ui.layout.access_denied')}</h2>
          <p className="text-xs text-slate-500 leading-relaxed mb-6">
            {t('ui.layout.login_required_1')}<br />
            {t('ui.layout.login_required_2')}
          </p>
          <div className="flex flex-col gap-2.5 w-full">
            <Button asChild className="w-full h-11 font-bold text-sm bg-primary hover:bg-primary/95 shadow-md">
              <Link href={`/login?redirect=${encodeURIComponent(pathname)}`}>
                {t('ui.layout.go_login')}
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full h-10 text-xs font-semibold text-slate-600">
              <Link href="/teacher/bus">
                {t('ui.layout.go_bus_teacher')}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 강사 직책 접근 통제 가드: 방과후 출석부 및 스쿨버스 탑승 관리만 허용
  const isInstructor = profile?.role === '강사';
  const isAllowedForInstructor = 
    pathname.startsWith('/teacher/afterschool') || 
    pathname.startsWith('/teacher/bus') || 
    pathname.startsWith('/attendance/share/');

  if (!authLoading && user && isInstructor && !isAllowedForInstructor) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-4 font-sans text-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-200/80 max-w-md w-full flex flex-col items-center">
          <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-4 text-amber-600">
            <ShieldAlert className="w-9 h-9 stroke-[2]" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">{t('ui.layout.access_restricted')}</h2>
          <p className="text-xs text-slate-500 leading-relaxed mb-6">
            {t('ui.layout.instructor_only_1')} <strong>{t('ui.layout.afterschool_attendance')}</strong>, <strong>{t('ui.feature.bus')}</strong> {t('ui.layout.instructor_only_2')}
          </p>
          <div className="flex flex-col gap-2.5 w-full">
            <Button asChild className="w-full h-11 font-bold text-sm bg-teal-600 hover:bg-teal-700 text-white shadow-md">
              <Link href="/teacher/afterschool">
                {t('ui.layout.go_afterschool_attendance')}
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full h-10 text-xs font-semibold text-slate-600">
              <Link href="/teacher/bus">
                {t('ui.layout.go_bus_boarding')}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const showHomeButton = pathname.startsWith('/admin') || pathname.startsWith('/teacher') || pathname === '/inbox';
  const homeHref = isInstructor ? '/teacher/afterschool' : '/';
  const headerStickyClass = 'sticky top-0 z-30 shrink-0';
  const headerRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    if (!headerRef.current) return;
    const updateHeight = () => {
      if (headerRef.current) {
        const height = headerRef.current.offsetHeight;
        document.documentElement.style.setProperty('--site-header-height', `${height}px`);
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(headerRef.current);
    window.addEventListener('resize', updateHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, []);

  return (
    <div
      className="flex flex-col bg-background w-full max-w-full min-w-0 min-h-0 overflow-hidden overscroll-none"
      style={{
        // 100dvh를 기본값으로 쓰되, (app)/layout.tsx의 데스크톱 상단 AppHeader·하단
        // AppFooter 아래/위에 중첩되어 렌더링되는 경우 그 실제 높이만큼 빼서
        // 화면 높이를 초과해 아래 내용이 잘리거나 sticky 헤더가 겹치는 문제를 방지한다.
        // 이 CSS 변수들이 없는 단독 페이지(/teacher/bus 등)에서는 0px로 대체되어
        // 기존과 동일하게 100dvh 그대로 적용된다.
        height: 'calc(100dvh - var(--app-header-height, 0px) - var(--app-footer-height, 0px))',
        maxHeight: 'calc(100dvh - var(--app-header-height, 0px) - var(--app-footer-height, 0px))',
      }}
    >
       <header ref={headerRef} className={`${headerStickyClass} flex flex-col gap-1 border-b bg-card/95 px-2.5 sm:px-4 md:px-6 py-1.5 sm:py-2 backdrop-blur-md shadow-xs w-full max-w-full`}>
          {/* 모바일 뷰 (sm:hidden): 2줄 레이아웃 */}
          <div className="flex sm:hidden flex-col gap-1.5 w-full min-w-0">
              {/* Row 1: 뒤로가기/홈 + 타이틀 + 언어선택기 */}
              <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                      {user ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {pathname !== '/' && (
                            <Button variant="outline" size="icon" className="h-8 w-8 shrink-0" onClick={() => router.back()} title={t('ui.common.back')}>
                              <ArrowLeft className="h-4 w-4" />
                              <span className="sr-only">Back</span>
                            </Button>
                          )}
                          {showHomeButton && (
                            <Button asChild variant="outline" size="icon" className="h-8 w-8 shrink-0" title={isInstructor ? t('ui.layout.afterschool_home') : t('ui.layout.approval_home')}>
                              <Link href={homeHref}>
                                <Home className="h-4 w-4" />
                                <span className="sr-only">Home</span>
                              </Link>
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 px-2 py-1 bg-indigo-50/90 text-indigo-700 rounded-lg border border-indigo-200/70 text-xs font-bold shrink-0 shadow-xs">
                          {pathname.startsWith('/attendance/share/') ? (
                            <span className="font-extrabold tracking-tight">{t('ui.layout.kis_attendance')}</span>
                          ) : (
                            <>
                              <Bus className="h-4 w-4 text-indigo-600 shrink-0" />
                              <span className="font-extrabold tracking-tight">KIS BUS</span>
                            </>
                          )}
                        </div>
                      )}

                      {!hideTitle && (
                        <div className="min-w-0 flex-1 flex items-center overflow-hidden">
                          {mobileHeaderRow1 ? (
                            mobileHeaderRow1
                          ) : (
                            <div className="text-sm font-bold font-headline text-slate-800 dark:text-slate-100 truncate">
                              {renderMobileTitle()}
                            </div>
                          )}
                        </div>
                      )}
                  </div>

                  {/* Row 1 우측: rightActions(mobileSubHeader 없을 때만) + 모바일 프로필(서명) 버튼 + LanguageSwitcher + 로그아웃 */}
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      {!mobileSubHeader && rightActions}
                      {user && profile && isPhone && (
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-slate-600 hover:bg-muted" title={t('ui.layout.kis_messenger')}>
                          <a href="/messenger/" aria-label={t('ui.layout.open_messenger')}>
                            <MessageCircle className="h-5 w-5" />
                          </a>
                        </Button>
                      )}
                      {user && profile && (
                        <ProfileModal>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full p-0 shrink-0 hover:bg-muted"
                            title={t('ui.layout.profile_signature')}
                          >
                            <Avatar className="h-8 w-8 shrink-0 border border-slate-200">
                              <AvatarImage src={user?.photoURL || ''} alt={profile?.name || ''} />
                              <AvatarFallback className="bg-slate-100 text-slate-800 text-xs font-bold">
                                {profile?.name?.charAt(0).toUpperCase() || <UserIcon className="h-4 w-4" />}
                              </AvatarFallback>
                            </Avatar>
                          </Button>
                        </ProfileModal>
                      )}
                      <LanguageSwitcher />
                      {user && (
                          <Button variant="outline" size="sm" onClick={handleLogout} className="h-8 px-2 text-xs text-rose-600 border-rose-200 hover:bg-rose-50" title={t('logout.button')}>
                            <LogOut className="h-4 w-4" />
                          </Button>
                      )}
                  </div>
              </div>

              {/* Row 2 (신설): mobileSubHeader (모바일 전용 추가 행: 강좌선택 + 선생님 페이지 + 운영상태 등) */}
              {mobileSubHeader && (
                  <div className="flex items-center justify-between gap-1.5 w-full min-w-0 pt-1 border-t border-slate-100/80 dark:border-slate-800/80">
                      {mobileSubHeader}
                  </div>
              )}

              {/* Row 3: titleActions 전체 폭 균등/나란히 배치 */}
              {titleActions && (
                  <div className="flex items-center justify-between gap-1 w-full min-w-0 pt-1 border-t border-slate-100/80 dark:border-slate-800/80">
                      {titleActions}
                  </div>
              )}
          </div>

          {/* 데스크탑 뷰 (hidden sm:flex): 1줄 레이아웃 */}
          <div className="hidden sm:flex w-full items-center justify-between gap-3 flex-nowrap min-w-0">
              {/* 좌측 영역: 뒤로가기/홈 + 타이틀 */}
              <div className="flex items-center gap-2 min-w-0">
                  {user ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {pathname !== '/' && (
                        <Button variant="outline" size="icon" className="h-8 w-8 shrink-0" onClick={() => router.back()} title={t('ui.common.back')}>
                          <ArrowLeft className="h-4 w-4" />
                          <span className="sr-only">Back</span>
                        </Button>
                      )}
                      {showHomeButton && (
                        <Button asChild variant="outline" size="icon" className="h-8 w-8 shrink-0" title={isInstructor ? t('ui.layout.afterschool_home') : t('ui.layout.approval_home')}>
                          <Link href={homeHref}>
                            <Home className="h-4 w-4" />
                            <span className="sr-only">Home</span>
                          </Link>
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 px-2 py-1 bg-indigo-50/90 text-indigo-700 rounded-lg border border-indigo-200/70 text-xs font-bold shrink-0 shadow-xs">
                      {pathname.startsWith('/attendance/share/') ? (
                        <span className="font-extrabold tracking-tight">{t('ui.layout.kis_attendance')}</span>
                      ) : (
                        <>
                          <Bus className="h-4 w-4 text-indigo-600 shrink-0" />
                          <span className="font-extrabold tracking-tight">KIS BUS</span>
                        </>
                      )}
                    </div>
                  )}

                  {!hideTitle && (
                    <div className="shrink-0 flex items-center">
                        <div className="text-base md:text-lg font-bold font-headline whitespace-nowrap shrink-0 text-slate-800 dark:text-slate-100">
                          {title || getPageTitle()}
                        </div>
                    </div>
                  )}
              </div>

              {/* 우측 영역: titleActions + rightActions (데스크톱 언어선택/로그아웃은 최상단 AppHeader로 일원화) */}
              <div className="flex items-center gap-2 min-w-0 flex-1 justify-end overflow-hidden">
              {titleActions && (
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar py-0.5 min-w-0">
              {titleActions}
              </div>
              )}
              
              {rightActions && (
              <div className="flex items-center gap-1.5 shrink-0">
                 {rightActions}
              </div>
              )}
              </div>
          </div>
          {headerContent && (
            <div className="w-full min-w-0 relative z-50">
              {headerContent}
            </div>
          )}
      </header>
      {/* 교감 선생님에게만: 결재 대기 중인 방과후 강사료 증빙서류 알림 */}
      <EvidenceApprovalNotice />
      <main className={cn(
        "flex-1 w-full max-w-full min-w-0 min-h-0",
        isFixedScreen
          ? "flex flex-col overflow-hidden"
          : "flex flex-col overflow-y-auto overscroll-contain",
        contentClassName || "p-2 sm:p-4 md:p-6 lg:p-8",
        !hideMobileBottomNav && (isFixedScreen ? "pb-16 lg:pb-0" : "pb-20 lg:pb-0")
      )}>
        {children}
      </main>
      {!hideMobileBottomNav && <MobileBottomNav />}
    </div>
  );
};
