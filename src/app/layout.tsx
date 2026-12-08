if (typeof window !== "undefined") {
  window.addEventListener('error', function(event) {
    if (event.error) {
      console.error("DEBUG_ERROR_STACK:", event.error.stack);
    }
  });
  window.addEventListener('unhandledrejection', function(event) {
    if (event.reason) {
      console.error("DEBUG_REJECTION_STACK:", event.reason.stack || event.reason.message || event.reason);
    }
  });
}

import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/components/auth-provider';
import { LanguageProvider } from '@/contexts/language-context';
import { FirebaseErrorListener } from '@/components/firebase-error-listener';
import { PwaInstallPrompt } from '@/components/pwa-install-prompt';
import { Toaster } from '@/components/ui/toaster';
import { AcademicCalendarSyncModal } from '@/components/academic-calendar-sync-modal';
import './globals.css';
import { cn } from '@/lib/utils';
import { Inter, Space_Grotesk, Source_Code_Pro } from 'next/font/google';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-space-grotesk' });
const sourceCodePro = Source_Code_Pro({ subsets: ['latin'], variable: '--font-source-code-pro' });

export const viewport: Viewport = {
  themeColor: '#0e6eb8',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'KIS 통합 포털',
  description: '호치민시한국국제학교 통합 포털 (전자결재, 학사일정, 방과후학교, 스쿨버스, 교원복무)',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'KIS 통합 포털',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico?v=3', sizes: 'any' },
      { url: '/icons/icon-192x192.png?v=3', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png?v=3', sizes: '512x512', type: 'image/png' },
      { url: '/icons/icon.svg?v=3', type: 'image/svg+xml' }
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png?v=3', sizes: '180x180', type: 'image/png' }
    ]
  }
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="KIS 통합 포털" />
      </head>
      <body
        className={cn(
          "min-h-screen bg-background font-body antialiased text-foreground",
          inter.variable,
          spaceGrotesk.variable,
          sourceCodePro.variable,
          process.env.NODE_ENV === 'development' ? 'debug-screens' : ''
        )}
      >
        <LanguageProvider>
          <AuthProvider>
            <FirebaseErrorListener />
            <div className="relative flex min-h-screen flex-col">
              {children}
            </div>
            <AcademicCalendarSyncModal />
            <PwaInstallPrompt />
            <Toaster />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
